import { batch, effect, signal } from "@preact/signals-core";
import {
  chatWrap,
  newChatMessage,
  proveReveal,
  unixNow,
  type ChatContent,
  type ChatMessage,
  type Hex,
  type MediaFile,
  type RevealField,
  type RevealProof,
  type RevealValues,
  type Signer,
} from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import { isMine, type ChatsState, type OpenChat } from "./chatsState";
import type { Photos } from "./photos";
import { createLoop } from "./reactive";
import type { Relays } from "./relays";
import type { State } from "./state";
import { rowId } from "./storage/tables";

const RETRY = 10_000;

/** What I can show to somebody. Null when it is not set or cannot be proven now. */
export type RevealSource = {
  values(fields: readonly RevealField[]): Promise<RevealValues>;
  /** Signers that prove the npub and the phone number, for those that are among the values. */
  signers(values: RevealValues): Promise<readonly Signer[]>;
  attestation(values: RevealValues): ChatMessageAttestation;
};
type ChatMessageAttestation = Extract<ChatContent, { type: "reveal-ok" }>["reveal"]["attestation"];

/** Sends my chat messages until a relay has them. */
export function createChats(state: State, { chats }: ChatsState, relays: Relays, photos: Photos, source: RevealSource) {
  const { tables, trusted } = state;
  /** Refused by all relays. `retry` tries again. */
  const failed = signal<ReadonlySet<Hex>>(new Set());
  const sending = signal<ReadonlySet<Hex>>(new Set());

  /** Stores it at once. The loop sends it. */
  function say(chatId: string, content: ChatContent): ChatMessage | null {
    const chat = chats.peek().get(chatId);
    if (!chat) return null;
    const known = chat.messages.map(({ message }) => message);
    const message = newChatMessage(content, { me: chat.me.pk, pair: chat.pair, known, now: unixNow() });
    tables.message.put(rowId(message.id), { chat: chatId, message });
    loop.wake();
    return message;
  }

  const unsent = (chat: OpenChat) => chat.messages.filter(({ message, sent }) => !sent && isMine(chat, message) && !failed.value.has(message.id));

  /** A picture is on a server before the message that names it goes out. Only the device that added it knows. */
  function isReady({ id, message, uploaded }: OpenChat["messages"][number]): boolean {
    const photo = photoIn(message);
    if (!photo || uploaded) return true;
    if (!photos.hasUploaded(photo.encryptedHash)) return false;
    tables.message.change(id, { uploaded: true });
    return true;
  }

  /** What I wrote before I left, refused or blocked somebody, and what I deleted, does not go out after that. */
  function isWanted(chat: OpenChat, { id, type }: ChatMessage): boolean {
    if (!chat.messages.some(({ message }) => message.id === id)) return false;
    if (type === "leave" || type === "decline" || type === "cancel" || type === "delete") return true;
    const { phase, decided, timeline } = chat.state;
    if (type === "reveal-ok" && phase !== "accepted") return false;
    const hasEnded = decided !== null && decided.type !== "accept" && isMine(chat, decided);
    return !hasEnded && !chat.row.blocked && !timeline.some((item) => item.type === "deleted" && item.message.id === id);
  }

  const loop = createLoop(async () => {
    if (!relays.pool()) return true;
    for (const chat of chats.value.values()) {
      emptyDeleted(chat);
      if (chat.state.phase !== "accepted" || chat.row.blocked) tables._unsent.remove(chat.id);
    }
    if (!(await state.requiredDatabase().saved())) return false;
    for (const chat of chats.value.values()) {
      for (const row of unsent(chat)) {
        if (sending.value.has(row.message.id)) continue;
        if (!isWanted(chat, row.message)) giveUp(row.message);
        else if (isReady(row)) void send(chat, row.message);
      }
      if (chat.state.reveal.due) void answer(chat.id, chat.state.reveal.due.id, chat.state.reveal.due.fields).catch(() => {});
    }
    return true;
  });

  /** The chat still shows that there was a message, so only what it said goes away. */
  function emptyDeleted(chat: OpenChat) {
    for (const { type, message } of chat.state.timeline) {
      if (type !== "deleted") continue;
      const { id, from, at } = message;
      if (message.type === "file") tables.message.change(rowId(id), { message: { type: "text", text: "", re: null, id, from, at } });
      else if (message.text !== "") tables.message.change(rowId(id), { message: { ...message, text: "" } });
    }
  }

  /** A request stays, because the chat is shown by it. */
  function giveUp({ id, type }: ChatMessage) {
    if (type === "request") mark(failed, id, true);
    else tables.message.remove(rowId(id));
  }

  async function send(chat: OpenChat, message: ChatMessage) {
    const { id, me, pair, row } = chat;
    const to = trusted(row.relays);
    mark(sending, message.id, true);
    const wrap = () => chatWrap(secp, message, me, pair, unixNow());
    const isStillWanted = () => {
      const now = chats.peek().get(id);
      return now !== undefined && isWanted(now, message);
    };
    // One relay is enough for the user, so the others are not waited for.
    const results = relays.publish(to, wrap, { lane: "market", urgent: true, isWanted: isStillWanted });
    const isTaken = await Promise.any(results.map((result) => result.then(({ status }) => status === "accepted" || Promise.reject(new Error(status))))).catch(() => false);
    mark(sending, message.id, false);
    if (isTaken) return tables.message.change(rowId(message.id), { sent: true });
    const answers = await Promise.all(results);
    const isRefused = to.length === 0 || answers.every(({ status }) => status === "rejected");
    if (!isStillWanted()) loop.wake();
    else if (isRefused) mark(failed, message.id, true);
    else setTimeout(loop.wake, RETRY);
  }

  /** Sends what a question asked for. Rejects when a signer does not answer. */
  async function answer(chatId: string, ask: Hex, fields: readonly RevealField[]) {
    const id = `${chatId} ${ask}`;
    const chat = chats.peek().get(chatId);
    if (!chat || answering.has(id)) return;
    answering.add(id);
    try {
      const values = await source.values(fields);
      const to = chat.isAuthor ? chat.pair.request : chat.pair.offer;
      const proofs: RevealProof[] = [];
      for (const signer of await source.signers(values)) proofs.push(await proveReveal(signer, { from: chat.me.pk, to, ask, values }));
      // The signer may have taken minutes, and the question may be closed by now.
      const { open, due } = chats.peek().get(chatId)?.state.reveal ?? {};
      if (open?.id !== ask && due?.id !== ask) return;
      say(chatId, { type: "reveal-ok", re: ask, reveal: { values, proofs, attestation: source.attestation(values) } });
    } finally {
      answering.delete(id);
    }
  }
  const answering = new Set<string>();

  return {
    failed,
    sending,
    say,
    answer,
    unsent,
    retry(messageId: Hex) {
      mark(failed, messageId, false);
      loop.wake();
    },
    /** For a message that never left this device. */
    drop: (messageId: Hex) => tables.message.remove(rowId(messageId)),
    start: () =>
      effect(() => {
        void [chats.value, failed.value, tables._picture.rows(), state.trustedRelays.value];
        loop.wake();
      }),
    stop() {
      loop.stop();
      batch(() => {
        failed.value = new Set();
        sending.value = new Set();
      });
    },
  };
}
export type Chats = ReturnType<typeof createChats>;

export function photoIn(message: ChatMessage): MediaFile | null {
  if (message.type === "file") return message.file;
  return message.type === "reveal-ok" ? message.reveal.values.photo : null;
}

function mark(set: { value: ReadonlySet<string>; peek(): ReadonlySet<string> }, id: string, isIn: boolean) {
  const next = new Set(set.peek());
  if (isIn) next.add(id);
  else next.delete(id);
  set.value = next;
}

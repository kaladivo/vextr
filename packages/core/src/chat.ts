import { chatTemplate, parseChatMessage, type ChatContent, type ChatMessage, type ChatPair, type Trade } from "./chat-message";
import { toRumor, type NostrEvent, type Rumor } from "./event";
import { check } from "./parse";
import type { Reveal, RevealField } from "./reveal";
import type { Hex, KeyPair, Secp } from "./secp";
import { byText, sorted } from "./sorted";
import { DAY } from "./time";
import { wrapRumor } from "./wrap";

/** How long relays are asked to keep a chat message for a device that is offline. */
const RELAY_LIFETIME = 90 * DAY;

export type Phase = "none" | "requested" | "accepted" | "declined" | "cancelled" | "left";

export type TradeState = {
  readonly id: Hex;
  readonly trade: Trade;
  readonly by: "me" | "them";
  /** The other side approved exactly this proposal. */
  readonly agreed: boolean;
};

export type RevealState = {
  /** An open question. `by: "me"` waits for them, `by: "them"` waits for my answer. */
  readonly open: { readonly id: Hex; readonly by: "me" | "them"; readonly fields: readonly RevealField[] } | null;
  readonly refused: boolean;
  /** They said yes to my question. Send my values for these fields now, naming this id. */
  readonly due: { readonly id: Hex; readonly fields: readonly RevealField[] } | null;
  readonly sent: boolean;
  /** What they revealed, newest last. Check each one with `checkReveal`. */
  readonly received: readonly { readonly ask: Hex; readonly reveal: Reveal }[];
};

export type TimelineItem = {
  readonly message: ChatMessage<Extract<ChatContent, { type: "text" | "file" | "request" }>>;
  readonly reactions: readonly { readonly from: Hex; readonly emoji: string }[];
};

export type ChatState = {
  readonly phase: Phase;
  readonly request: ChatMessage<Extract<ChatContent, { type: "request" }>> | null;
  readonly trade: TradeState | null;
  /** The number for my next proposal. */
  readonly nextTrade: number;
  readonly reveal: RevealState;
  readonly timeline: readonly TimelineItem[];
};

type OfType<T extends ChatContent["type"]> = ChatMessage<Extract<ChatContent, { type: T }>>;

/**
 * The state is a function of the set of messages. Arrival order and duplicates cannot change it, and a message that
 * answers an unknown one has no effect until that one arrives.
 */
export function chatState(messages: readonly ChatMessage[], pair: ChatPair, me: Hex): ChatState {
  const unique = new Map(messages.map((message) => [message.id, message])).values();
  const all = sorted(unique, (a, b) => a.at - b.at || byText(a.id, b.id));
  const request = ofType(all, "request").findLast(({ from }) => from === pair.request) ?? null;
  const phase = request ? phaseOf(all, request.id, pair) : "none";
  const proposals = request ? proposalsOf(all, request.id) : [];
  return {
    phase,
    request,
    trade: request && wasAccepted(all, request.id, pair) ? tradeOf(all, proposals, me) : null,
    nextTrade: proposals.reduce((highest, { n }) => Math.max(highest, n), 0) + 1,
    reveal: revealOf(all, phase === "accepted" ? (request?.id ?? null) : null, me),
    timeline: timelineOf(all),
  };
}

/** My next message. Store it, then send it with `chatWrap` until a relay takes it. `known` are the messages so far. */
export function newChatMessage(
  content: ChatContent,
  { me, pair, known, now }: { readonly me: Hex; readonly pair: ChatPair; readonly known: readonly ChatMessage[]; readonly now: number },
): ChatMessage {
  const message = parseChatMessage(toMyRumor(content, me, pair, nextMessageTime(known, now)), pair);
  check(message !== null && toMyRumor(message, me, pair, message.at).id === message.id, "chat message");
  return message;
}

/** Wraps a message of mine. Every copy has the same id, so sending it again shows nothing twice. */
export function chatWrap(secp: Secp, message: ChatMessage, me: KeyPair, pair: ChatPair, now: number): NostrEvent {
  const rumor = toMyRumor(message, me.pk, pair, message.at);
  check(rumor.id === message.id, "chat message");
  return wrapRumor(secp, rumor, { author: me, to: peerOf(me.pk, pair), now, relayExpiry: now + RELAY_LIFETIME }).wrap;
}

function toMyRumor(content: ChatContent, me: Hex, pair: ChatPair, at: number): Rumor {
  return toRumor(chatTemplate(content, peerOf(me, pair), at), me);
}

function peerOf(me: Hex, { offer, request }: ChatPair): Hex {
  return me === offer ? request : offer;
}

/**
 * Never earlier than what I have seen, so an answer sorts after its question even when my clock is behind.
 * A message from far in the future cannot drag my clock along by more than a day.
 */
export function nextMessageTime(messages: readonly ChatMessage[], now: number): number {
  return Math.min(
    now + DAY,
    messages.reduce((time, { at }) => Math.max(time, at + 1), now),
  );
}

function ofType<T extends ChatContent["type"]>(messages: readonly ChatMessage[], type: T): OfType<T>[] {
  return messages.filter((message): message is OfType<T> => message.type === type);
}

/** Leaving and cancelling win over an answer that crossed them on the way. */
function phaseOf(messages: readonly ChatMessage[], requestId: Hex, pair: ChatPair): Phase {
  const about = messages.filter((message) => "re" in message && message.re === requestId);
  if (about.some(({ type }) => type === "leave")) return "left";
  if (about.some(({ type, from }) => type === "cancel" && from === pair.request)) return "cancelled";
  const answer = about.findLast(({ type, from }) => from === pair.offer && (type === "accept" || type === "decline"));
  if (!answer) return "requested";
  return answer.type === "accept" ? "accepted" : "declined";
}

function wasAccepted(messages: readonly ChatMessage[], requestId: Hex, pair: ChatPair): boolean {
  return ofType(messages, "accept").some(({ from, re }) => from === pair.offer && re === requestId);
}

/** How far a number may be ahead of the count, because messages can arrive late or never. */
const NUMBER_GAP = 100;

/** Honest numbers grow by one. Without a limit, the largest possible number would end the talk about terms. */
function proposalsOf(messages: readonly ChatMessage[], requestId: Hex): OfType<"trade">[] {
  const proposals = ofType(messages, "trade").filter(({ re }) => re === requestId);
  return proposals.filter(({ n }) => n <= proposals.length + NUMBER_GAP);
}

/** Only the proposal with the highest number counts. It needs its own approval, so it cancels what was agreed before. */
function tradeOf(messages: readonly ChatMessage[], proposals: readonly OfType<"trade">[], me: Hex): TradeState | null {
  const [proposal] = sorted(proposals, (a, b) => b.n - a.n || byText(a.id, b.id));
  if (!proposal) return null;
  const { id, from, trade } = proposal;
  const agreed = ofType(messages, "trade-ok").some((ok) => ok.re === id && ok.from !== from);
  return { id, trade, by: from === me ? "me" : "them", agreed };
}

/** Questions and duties exist only in the accepted request. What was already revealed stays known. */
function revealOf(messages: readonly ChatMessage[], acceptedId: Hex | null, me: Hex): RevealState {
  const asks = ofType(messages, "reveal-ask");
  const answers = new Map<string, OfType<"reveal-ok">>();
  for (const ok of ofType(messages, "reveal-ok")) {
    const key = `${ok.re} ${ok.from === me}`;
    // Each side answers a question once.
    if (!answers.has(key)) answers.set(key, ok);
  }
  const said = (ask: OfType<"reveal-ask">, mine: boolean) => answers.get(`${ask.id} ${mine}`);
  const answered = (ask: OfType<"reveal-ask">) => said(ask, ask.from !== me) !== undefined;

  const current = asks.filter(({ re }) => re === acceptedId);
  const latest = current.at(-1);
  const refused = ofType(messages, "reveal-no").some(({ re, from }) => re === latest?.id && from !== latest.from);
  const isOpen = latest !== undefined && !refused && !answered(latest);
  const due = current.findLast((ask) => ask.from === me && answered(ask) && !said(ask, true));
  return {
    open: isOpen ? { id: latest.id, by: latest.from === me ? "me" : "them", fields: latest.fields } : null,
    refused: refused && latest !== undefined && !answered(latest),
    due: due ? { id: due.id, fields: due.fields } : null,
    sent: asks.some((ask) => said(ask, true) !== undefined),
    received: asks.filter(answered).flatMap((ask) => {
      const theirs = said(ask, false);
      return theirs ? [{ ask: ask.id, reveal: theirs.reveal }] : [];
    }),
  };
}

/** People can delete only what they wrote, and each has one reaction per message. */
function timelineOf(messages: readonly ChatMessage[]): TimelineItem[] {
  const deleted = new Set(ofType(messages, "delete").flatMap(({ from, ids }) => ids.map((id) => `${from} ${id}`)));
  const isDeleted = ({ id, from }: ChatMessage) => deleted.has(`${from} ${id}`);
  const reactions = new Map<Hex, Map<Hex, string>>();
  for (const reaction of ofType(messages, "reaction")) {
    if (isDeleted(reaction)) continue;
    const { re, from, emoji } = reaction;
    reactions.set(re, (reactions.get(re) ?? new Map<Hex, string>()).set(from, emoji));
  }
  return messages.flatMap((message) => {
    if (message.type !== "text" && message.type !== "file" && message.type !== "request") return [];
    if (isDeleted(message)) return [];
    return [{ message, reactions: [...(reactions.get(message.id) ?? [])].map(([from, emoji]) => ({ from, emoji })) }];
  });
}

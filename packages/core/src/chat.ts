import { chatTemplate, parseChatMessage, type ChatContent, type ChatMessage, type ChatPair, type Trade } from "./chat-message";
import { toRumor, type NostrEvent, type Rumor } from "./event";
import { readPayments } from "./offer";
import { check } from "./parse";
import { REVEAL_FIELDS, type Reveal, type RevealField } from "./reveal";
import type { Hex, KeyPair, Secp } from "./secp";
import { byText, sorted } from "./sorted";
import { DAY, unixNow } from "./time";
import { fitsWrap, wrapRumor } from "./wrap";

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
  /** They said yes to my question. Send my values for these fields now, naming this id. Never more than they gave. */
  readonly due: { readonly id: Hex; readonly fields: readonly RevealField[] } | null;
  /** I said yes to their question and their values have not arrived. They may never come. */
  readonly waiting: { readonly id: Hex; readonly fields: readonly RevealField[] } | null;
  /** What they have from me. */
  readonly sent: readonly RevealField[];
  /** What they revealed, newest last. Check each one with `checkReveal`. */
  readonly received: readonly { readonly ask: Hex; readonly reveal: Reveal }[];
};

type WrittenMessage = ChatMessage<Extract<ChatContent, { type: "text" | "file" | "request" }>>;

/** What a chat shows, oldest first. */
export type TimelineItem =
  | {
      readonly type: "message";
      readonly message: WrittenMessage;
      readonly reactions: readonly { readonly from: Hex; readonly emoji: string }[];
    }
  | { readonly type: "deleted"; readonly message: WrittenMessage }
  /** Lines from the app itself. Each stands where the message that caused it was sent. `revealed`: they showed me something for the first time. */
  | { readonly type: "accepted" | "revealed"; readonly message: ChatMessage }
  | { readonly type: "proposed" | "agreed"; readonly message: ChatMessage; readonly trade: TradeState };

type TimelineEvent = { readonly type: "accepted" | "revealed" } | { readonly type: "proposed" | "agreed"; readonly trade: TradeState };

export type Decision = ChatMessage<Extract<ChatContent, { type: "accept" | "decline" | "cancel" | "leave" }>>;

export type ChatState = {
  readonly phase: Phase;
  readonly request: ChatMessage<Extract<ChatContent, { type: "request" }>> | null;
  /** The message that made the phase: who answered, cancelled or left, and why. Null while the request waits. */
  readonly decided: Decision | null;
  readonly trade: TradeState | null;
  /** The proposals before `trade`, newest first. */
  readonly earlierTrades: readonly TradeState[];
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
  const decided = request ? decisionOf(all, request.id, pair) : null;
  const phase = !request ? "none" : decided ? PHASES[decided.type] : "requested";
  const proposals = request ? proposalsOf(all, request.id) : [];
  const trades = request && wasAccepted(all, request.id, pair) ? tradesOf(all, proposals, me) : [];
  const reveal = revealOf(all, phase === "accepted" ? (request?.id ?? null) : null, me);
  const [trade = null, ...earlierTrades] = trades;
  return {
    phase,
    request,
    decided,
    trade,
    earlierTrades,
    nextTrade: proposals.reduce((highest, { n }) => Math.max(highest, n), 0) + 1,
    reveal,
    timeline: timelineOf(all, eventsOf(all, trades, reveal, pair, me)),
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

/** Receivers drop a message that is larger. Only a request can be, because it has many proofs next to its text. */
export function fitsChat(content: ChatContent, me: Hex, pair: ChatPair): boolean {
  return fitsWrap(toMyRumor(content, me, pair, unixNow()));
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

const PHASES = { accept: "accepted", decline: "declined", cancel: "cancelled", leave: "left" } as const;

/** Leaving and cancelling win over an answer that crossed them on the way. */
function decisionOf(messages: readonly ChatMessage[], requestId: Hex, pair: ChatPair): Decision | null {
  const about = messages.filter(
    (message): message is Decision => message.type in PHASES && "re" in message && message.re === requestId,
  );
  return (
    about.find(({ type }) => type === "leave") ??
    about.find(({ type, from }) => type === "cancel" && from === pair.request) ??
    about.findLast(({ type, from }) => from === pair.offer && (type === "accept" || type === "decline")) ??
    null
  );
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

/** Only the first one counts. It needs its own approval, so it cancels what was agreed before. Of two that crossed on their way, one never counted. */
function tradesOf(messages: readonly ChatMessage[], proposals: readonly OfType<"trade">[], me: Hex): TradeState[] {
  const inTurn = sorted(proposals, (a, b) => b.n - a.n || byText(a.id, b.id));
  return inTurn.filter(({ n }, i) => n !== inTurn[i - 1]?.n).map(({ id, from, trade }) => ({
    id,
    trade: { ...trade, payments: readPayments(trade.payments) },
    by: from === me ? "me" : "them",
    agreed: ofType(messages, "trade-ok").some((ok) => ok.re === id && ok.from !== from),
  }));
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
  const refusals = ofType(messages, "reveal-no");
  const isRefused = (ask: OfType<"reveal-ask">) => refusals.some(({ re, from }) => re === ask.id && from !== ask.from);
  /** A no closes the question, whatever time a yes claims, unless the exchange was complete. */
  const answered = (ask: OfType<"reveal-ask">) =>
    said(ask, ask.from !== me) !== undefined && (!isRefused(ask) || said(ask, ask.from === me) !== undefined);

  const mine = asks.flatMap((ask) => said(ask, true) ?? []);

  const current = asks.filter(({ re }) => re === acceptedId);
  const latest = current.at(-1);
  const refused = latest !== undefined && isRefused(latest);
  const isOpen = latest !== undefined && !refused && !answered(latest);
  // A newer question replaces the older ones, so a late yes to one of those gets nothing.
  const due = latest?.from === me && answered(latest) && !said(latest, true) ? latest : null;
  const dueFields = due?.fields.filter((field) => given(said(due, false)).includes(field)) ?? [];
  const waiting = current.findLast((ask) => ask.from !== me && answered(ask) && !said(ask, false));
  return {
    open: isOpen ? { id: latest.id, by: latest.from === me ? "me" : "them", fields: latest.fields } : null,
    refused: refused && !answered(latest),
    due: due && dueFields.length > 0 ? { id: due.id, fields: dueFields } : null,
    waiting: waiting ? { id: waiting.id, fields: waiting.fields } : null,
    sent: REVEAL_FIELDS.filter((field) => mine.some((ok) => given(ok).includes(field))),
    received: asks.filter(answered).flatMap((ask) => {
      const theirs = said(ask, false);
      return theirs ? [{ ask: ask.id, reveal: theirs.reveal }] : [];
    }),
  };
}

function given(answer: OfType<"reveal-ok"> | undefined): RevealField[] {
  return REVEAL_FIELDS.filter((field) => answer && answer.reveal.values[field] !== null);
}

/**
 * The answer to a question with other fields than they asked for: no to this question, and a question of my own. They
 * have to agree again. Send both in this order.
 */
export function answerWithOtherFields(
  open: { readonly id: Hex },
  requestId: Hex,
  fields: readonly RevealField[],
): readonly ChatContent[] {
  return [
    { type: "reveal-no", re: open.id },
    { type: "reveal-ask", re: requestId, fields },
  ];
}

/** By the id of the message that caused it. */
function eventsOf(
  messages: readonly ChatMessage[],
  trades: readonly TradeState[],
  { received }: RevealState,
  pair: ChatPair,
  me: Hex,
): Map<Hex, TimelineEvent> {
  const [requests, answers, oks] = [ofType(messages, "request"), ofType(messages, "accept"), ofType(messages, "trade-ok")];
  const accepts = requests.map((request) => answers.find(({ from, re }) => request.from === pair.request && from === pair.offer && re === request.id));
  const approvalOf = ({ id, by }: TradeState) => oks.find(({ from, re }) => re === id && (from === me) !== (by === "me"));
  const reveal = ofType(messages, "reveal-ok").find(({ from, re }) => from !== me && received.some(({ ask }) => ask === re));
  const line = (event: TimelineEvent, cause: ChatMessage | undefined) => (cause ? [[cause.id, event] as const] : []);
  return new Map([
    ...accepts.flatMap((accept) => line({ type: "accepted" }, accept)),
    ...trades.map((trade) => [trade.id, { type: "proposed", trade }] as const),
    ...trades.flatMap((trade) => line({ type: "agreed", trade }, approvalOf(trade))),
    ...line({ type: "revealed" }, reveal),
  ]);
}

/** People can delete only what they wrote, and each has one reaction per message. */
function timelineOf(messages: readonly ChatMessage[], events: ReturnType<typeof eventsOf>): TimelineItem[] {
  const deleted = new Set(ofType(messages, "delete").flatMap(({ from, ids }) => ids.map((id) => `${from} ${id}`)));
  const isDeleted = ({ id, from }: ChatMessage) => deleted.has(`${from} ${id}`);
  const reactions = new Map<Hex, Map<Hex, string>>();
  for (const reaction of ofType(messages, "reaction")) {
    if (isDeleted(reaction)) continue;
    const { re, from, emoji } = reaction;
    reactions.set(re, (reactions.get(re) ?? new Map<Hex, string>()).set(from, emoji));
  }
  return messages.flatMap((message): TimelineItem[] => {
    const event = events.get(message.id);
    if (event) return [{ ...event, message }];
    if (message.type !== "text" && message.type !== "file" && message.type !== "request") return [];
    if (isDeleted(message)) return [{ type: "deleted", message }];
    return [{ type: "message", message, reactions: [...(reactions.get(message.id) ?? [])].map(([from, emoji]) => ({ from, emoji })) }];
  });
}

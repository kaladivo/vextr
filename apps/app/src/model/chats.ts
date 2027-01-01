import type { Page, ReportReason } from "./market";
import type { Outcome, Reason } from "./outcome";
import type { Reveal } from "./reveal";
import type { AvatarSeed, Connection, Id, OfferSummary, Photo, PhotoProblem, PickedPhoto, Seconds } from "./shared";
import type { SafetyTip, Trade, TradeTerms } from "./trade";

export { MAX_CIRCLE_PROOFS, MAX_TEXT } from "@vextr/core";

/** Hidden until they show themselves. `known.name` stays null when they showed only a phone number or an npub. */
export type ChatPerson = {
  readonly avatar: AvatarSeed;
  readonly known: { readonly name: string | null; readonly photo: Photo | null } | null;
};

/** `mine`: I am the author, so `connections` say how the person who asked is connected to me. */
export type ChatOffer = OfferSummary & { readonly id: Id; readonly mine: boolean };

export type Preview =
  | { readonly type: "text"; readonly text: string; readonly mine: boolean }
  /** `revealed`: they showed me who they are. */
  | { readonly type: "photo" | "deleted" | "revealed"; readonly mine: boolean };

/** The most important thing to know about a chat. */
export type ChatNote =
  | "new request"
  | "waiting for answer"
  | "accepted"
  | "declined"
  | "cancelled"
  | "left"
  | "blocked"
  | "offer ended"
  | "answer trade"
  | "trade sent"
  | "agreed"
  | "done"
  | "answer reveal"
  | "revealed";

export type ChatRow = {
  readonly id: Id;
  readonly person: ChatPerson;
  readonly connections: readonly Connection[];
  readonly offer: ChatOffer;
  readonly preview: Preview;
  readonly at: Seconds;
  readonly unread: number;
  readonly note: ChatNote;
};

/** Everything a row shows that can be searched, also the people and the clubs we have in common. */
export const searchTextsOf = ({ offer, person, connections, preview }: ChatRow): readonly string[] => {
  const inCommon = connections.flatMap((item) => ("person" in item ? item.person.name : item.via === "club" ? item.name : []));
  return [offer.title, offer.text, person.known?.name ?? inCommon.join(" "), preview.type === "text" ? preview.text : ""];
};

export type ChatList = {
  readonly isLoading: boolean;
  /** Received ones that wait for my answer. */
  readonly requests: readonly ChatRow[];
  /** Newest first, with the requests I sent. */
  readonly chats: readonly ChatRow[];
  readonly empty: "no chats" | "nothing found" | null;
};

/**
 * `waiting`: no connection, which is no error. `late`: servers do not answer, and the app keeps trying. `not saved`: the
 * device is full, and nothing is sent before it is saved. `failed`: servers refused it, `retry` helps.
 */
export type Delivery = "waiting" | "sending" | "late" | "not saved" | "sent" | "failed";

/** Decides what is at the bottom: `open` has the composer, `asked me` the two buttons, `asked them` cancel. */
export type ChatPhase =
  | { readonly type: "asked me" }
  | { readonly type: "asked them"; readonly delivery: Delivery }
  | { readonly type: "open" }
  /** `askAgainAt` is set when they declined me. */
  | {
      readonly type: "declined";
      readonly by: "me" | "them";
      readonly reason: string | null;
      readonly askAgainAt: Seconds | null;
    }
  | { readonly type: "cancelled" | "left"; readonly by: "me" | "them" }
  | { readonly type: "blocked" }
  /** The offer ended before the request was answered. */
  | { readonly type: "offer ended" };

/** One pinned step at a time. */
export type NextStep =
  | "answer reveal"
  | "answer trade"
  | "answer changed trade"
  | "wait for trade"
  | "propose trade"
  | "meet"
  /** Say thanks. Offer to end the offer when it is mine and still active. */
  | "done";

export type Chat = {
  readonly id: Id;
  readonly person: ChatPerson;
  readonly connections: readonly Connection[];
  readonly offer: ChatOffer;
  readonly phase: ChatPhase;
  readonly trade: Trade;
  readonly reveal: Reveal;
  /** Null unless the chat is open. */
  readonly next: NextStep | null;
  /** For the current terms. */
  readonly safety: readonly SafetyTip[];
  /** What I last said about it has not left this device. Null when it has. */
  readonly unsent: { readonly trade: Delivery | null; readonly reveal: Delivery | null };
  readonly unread: number;
};

export type MessageContent =
  | { readonly type: "request" | "text"; readonly text: string }
  | { readonly type: "photo"; readonly photo: Photo }
  | { readonly type: "deleted" }
  /** A line from the app itself. */
  | ChatEvent;

export type ChatEvent =
  | { readonly type: "event"; readonly event: "accepted" | "revealed" }
  | { readonly type: "event"; readonly event: "proposed"; readonly terms: TradeTerms }
  /** `isCurrent`: nobody proposed a change since. */
  | { readonly type: "event"; readonly event: "agreed"; readonly terms: TradeTerms; readonly isCurrent: boolean };

export type MessageRow = {
  readonly id: Id;
  readonly mine: boolean;
  readonly at: Seconds;
  /** The first one of a day here. */
  readonly startsDay: boolean;
  readonly content: MessageContent;
  readonly replyTo: { readonly id: Id; readonly preview: Preview } | null;
  readonly reactions: readonly { readonly emoji: string; readonly mine: boolean }[];
  /** Null for their messages, and for a line of the app once it is sent. */
  readonly delivery: Delivery | null;
};

export type ChatsModel = {
  useChats(search: string): ChatList;
  useChat(id: Id): Page<"chat", Chat>;
  /** Oldest first. A row keeps its object for as long as nothing in it changes. */
  useMessages(chatId: Id): readonly MessageRow[];
  markRead(chatId: Id): void;
  /** Text that was typed and not sent. It stays on this device until the chat ends. */
  useUnsent(chatId: Id): string;
  setUnsent(chatId: Id, text: string): void;

  accept(chatId: Id): void;
  decline(chatId: Id, reason: string | null): void;
  cancelRequest(chatId: Id): void;
  leave(chatId: Id): void;
  /**
   * Hides their offer, too. The person has another key for every offer, so only somebody who proved a number or an npub
   * here is also blocked as a friend, and in other chats where they proved it.
   */
  block(chatId: Id): void;
  /** It stays closed. Their offer is shown again. */
  unblock(chatId: Id): void;
  /** Blocks this chat and reports their offer like `market.report`. `unblock` takes it back. */
  report(chatId: Id, reason: ReportReason): void;

  /** `no room`: the device is full, and the message would be lost. */
  sendText(chatId: Id, text: string, replyTo: Id | null): Outcome<Reason<"empty" | "too long" | "no room">>;
  sendPhoto(chatId: Id, photo: PickedPhoto): Promise<Outcome<Reason<PhotoProblem | "no room">>>;
  retry(chatId: Id, messageId: Id): void;
  /** Null takes my reaction back. */
  react(chatId: Id, messageId: Id, emoji: string | null): void;
  /** Asks the other app to remove it, too. One that was never sent just disappears. */
  deleteMessage(chatId: Id, messageId: Id): void;

  propose(chatId: Id, terms: TradeTerms): Outcome<Reason<"empty" | "place too long" | "invalid amount">>;
  /** `tradeId` is the one on screen, so nobody agrees to terms they did not see. */
  agree(chatId: Id, tradeId: Id): Outcome<Reason<"terms changed">>;
  markDone(chatId: Id): void;
  addToCalendar(chatId: Id, title: string): Promise<Outcome<Reason<"denied" | "unavailable" | "no time">>>;
};

/** Theirs to answer comes before everything else. */
export function nextStep(trade: Trade, { question }: Reveal): NextStep {
  if (question.state === "they asked") return "answer reveal";
  switch (trade.state) {
    case "none":
      return "propose trade";
    case "proposed":
      return trade.by === "me" ? "wait for trade" : "answer trade";
    case "changed":
      return trade.by === "me" ? "wait for trade" : "answer changed trade";
    case "agreed":
      return "meet";
    case "done":
      return "done";
  }
}

export function chatNote(
  { phase, trade, reveal, offer }: Pick<Chat, "phase" | "trade" | "reveal" | "offer">,
): ChatNote {
  switch (phase.type) {
    case "asked me":
      return offer.status === "ended" ? "offer ended" : "new request";
    case "asked them":
      return offer.status === "ended" ? "offer ended" : "waiting for answer";
    case "open":
      break;
    default:
      return phase.type;
  }
  if (reveal.question.state === "they asked") return "answer reveal";
  switch (trade.state) {
    case "proposed":
    case "changed":
      return trade.by === "me" ? "trade sent" : "answer trade";
    case "agreed":
    case "done":
      return trade.state;
    case "none":
      return reveal.theirs ? "revealed" : "accepted";
  }
}

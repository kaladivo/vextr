import { MAX_TEXT, OFFER_LIMITS } from "@vextr/core";
import { chatNote, nextStep, searchTextsOf, type Chat, type ChatEvent, type ChatList, type ChatRow, type ChatsModel, type Delivery, type MessageRow } from "../chats";
import { readAmount } from "../drafts";
import { reversed, sorted } from "../list";
import type { Page } from "../market";
import { done, fail } from "../outcome";
import { matches } from "../search";
import type { Id } from "../shared";
import { changedTerms, NO_TERMS, safetyTips, type Trade, type TradeTerms } from "../trade";
import { newMessage, previewOf } from "./data/chats";
import { newId } from "./data/make";
import { continuePublishing } from "./offers";
import { keepPhoto } from "./photos";
import type { DemoState, StoredChat } from "./state";
import { getState, later, update, useDemo } from "./store";

const NOTHING: readonly MessageRow[] = [];
const ACCEPTED: ChatEvent = { type: "event", event: "accepted" };

const rows = new WeakMap<StoredChat, ChatRow>();

/** The same chat gives the same row. */
export function rowOf(chat: StoredChat): ChatRow {
  const known = rows.get(chat);
  if (known) return known;
  const { id, person, connections, offer, messages, unread } = chat;
  const last = reversed(messages).find(({ content }) => content.type !== "event" || content.event === "revealed");
  const row: ChatRow = {
    id,
    person,
    connections,
    offer,
    preview: last ? previewOf(last) : { type: "text", text: "", mine: true },
    at: messages.at(-1)?.at ?? 0,
    unread,
    note: chatNote(chat),
  };
  rows.set(chat, row);
  return row;
}

function chatList({ chats: all, isLoading }: DemoState, search: string): ChatList {
  const found = sorted(
    all.map(rowOf).filter((row) => matches(search, searchTextsOf(row))),
    (a, b) => b.at - a.at,
  );
  const empty = isLoading || found.length > 0 ? null : all.length === 0 ? "no chats" : "nothing found";
  return {
    isLoading,
    requests: found.filter(({ note }) => note === "new request"),
    chats: found.filter(({ note }) => note !== "new request"),
    empty,
  };
}

function chatPage({ chats: all, isLoading }: DemoState, id: Id): Page<"chat", Chat> {
  const chat = all.find((item) => item.id === id);
  if (!chat) return { state: isLoading ? "loading" : "gone" };
  const { messages: _, ...rest } = chat;
  const { trade, offer, phase, reveal } = chat;
  const terms = trade.state === "none" ? NO_TERMS : trade.terms;
  return {
    state: "ready",
    chat: {
      ...rest,
      next: phase.type === "open" ? nextStep(trade, reveal) : null,
      safety: safetyTips(offer, offer.mine, terms),
      unsent: { trade: null, reveal: null },
    },
  };
}

export function changeChat(id: Id, change: (chat: StoredChat) => Partial<StoredChat>) {
  update(({ chats: all }) => ({ chats: all.map((chat) => (chat.id === id ? { ...chat, ...change(chat) } : chat)) }));
}

const changeMessage = (chatId: Id, messageId: Id, change: Partial<MessageRow>) =>
  changeChat(chatId, ({ messages }) => ({
    messages: messages.map((message) => (message.id === messageId ? { ...message, ...change } : message)),
  }));

const findChat = (id: Id) => getState().chats.find((chat) => chat.id === id);

export const withEvent = (messages: readonly MessageRow[], content: ChatEvent) => [...messages, newMessage(messages, { mine: true, content })];

/** What was agreed before does not count any more. */
const withProposal = (messages: readonly MessageRow[], terms: TradeTerms) =>
  withEvent(
    messages.map((message) => {
      const { content } = message;
      return content.type === "event" && content.event === "agreed" ? { ...message, content: { ...content, isCurrent: false } } : message;
    }),
    { type: "event", event: "proposed", terms },
  );

function send(chatId: Id, content: MessageRow["content"], replyTo: MessageRow["replyTo"], willFail = false) {
  const id = newId("message");
  const delivery = getState().status.offline ? "waiting" : "sending";
  changeChat(chatId, ({ messages }) => ({
    messages: [...messages, newMessage(messages, { id, mine: true, content, replyTo, delivery })],
  }));
  if (delivery === "waiting") return update(({ status }) => ({ status: { ...status, queued: status.queued + 1 } }));
  later(600, () => changeMessage(chatId, id, { delivery: willFail ? "failed" : "sent" }));
}

/** The author of the offer says yes. */
export function answerRequest(id: Id) {
  changeChat(id, ({ phase, messages }) => ({
    messages: messages.map(sentNow),
    phase: phase.type === "asked them" ? { type: "asked them", delivery: "sent" } : phase,
  }));
  later(6000, () => {
    if (findChat(id)?.phase.type !== "asked them") return;
    changeChat(id, ({ messages, unread }) => ({ phase: { type: "open" }, messages: withEvent(messages, ACCEPTED), unread: unread + 1 }));
  });
}

const isWaiting = (delivery: Delivery | null) => delivery === "waiting" || delivery === "sending";
const sentNow = (message: MessageRow): MessageRow => (isWaiting(message.delivery) ? { ...message, delivery: "sent" } : message);

/** Everything that waited for a connection goes out. */
export function reachServers() {
  update(({ chats: all }) => ({
    chats: all.map((chat) =>
      chat.messages.some(({ delivery }) => isWaiting(delivery)) ? { ...chat, messages: chat.messages.map(sentNow) } : chat,
    ),
  }));
  for (const { id, phase } of getState().chats) {
    if (phase.type === "asked them" && isWaiting(phase.delivery)) answerRequest(id);
  }
  for (const { id, publishing } of getState().myOffers) {
    if (publishing.state === "waiting for connection") continuePublishing(id);
  }
}

function termsProblem({ price, sats, rate, place, time, payments }: TradeTerms) {
  const isEmpty = price === null && sats === null && !place && time === null && payments.length === 0;
  if (isEmpty) return "empty";
  if (place && place.length > OFFER_LIMITS.place) return "place too long";
  const areAmountsRight = [price, rate].every((money) => money === null || readAmount(money.amount) !== null);
  return areAmountsRight && (sats === null || (Number.isSafeInteger(sats) && sats > 0)) ? null : "invalid amount";
}

function agreeTo({ trade, messages }: StoredChat): Partial<StoredChat> {
  if (trade.state !== "proposed" && trade.state !== "changed") return {};
  return { trade: { ...trade, state: "agreed" }, messages: withEvent(messages, { type: "event", event: "agreed", terms: trade.terms, isCurrent: true }) };
}

const BLOCKED = { phase: { type: "blocked" }, unread: 0 } as const;
const CLOSED = { phase: { type: "left", by: "me" } } as const;

/** The chat about an offer goes with it. */
export const blockOffer = (offerId: Id, reported: boolean) =>
  update(({ offers, chats: all }) => ({
    offers: offers.map((offer) => (offer.id === offerId ? { ...offer, hidden: true, reported, chatId: null } : offer)),
    chats: all.map((chat) => (chat.offer.id === offerId ? { ...chat, ...BLOCKED } : chat)),
  }));

export const showOffer = (offerId: Id) =>
  update(({ offers, chats: all }) => ({
    offers: offers.map((offer) => (offer.id === offerId ? { ...offer, hidden: false, reported: false } : offer)),
    chats: all.map((chat) => (chat.offer.id === offerId && chat.phase.type === "blocked" ? { ...chat, ...CLOSED } : chat)),
  }));

function blockChat(chatId: Id, reported: boolean) {
  const offer = findChat(chatId)?.offer;
  if (offer?.mine) changeChat(chatId, () => BLOCKED);
  else if (offer) blockOffer(offer.id, reported);
}

export const chats: ChatsModel = {
  useChats: (search) => useDemo(chatList, search),
  useChat: (id) => useDemo(chatPage, id),
  useMessages: (chatId) =>
    useDemo(({ chats: all }: DemoState, id: Id) => all.find((chat) => chat.id === id)?.messages ?? NOTHING, chatId),
  markRead(chatId) {
    if (findChat(chatId)?.unread) changeChat(chatId, () => ({ unread: 0 }));
  },
  useUnsent: (chatId) => useDemo(({ unsent }: DemoState, id: Id) => unsent[id] ?? "", chatId),
  setUnsent: (chatId, text) => update(({ unsent }) => ({ unsent: { ...unsent, [chatId]: text } })),

  accept: (chatId) =>
    changeChat(chatId, ({ messages }) => ({ phase: { type: "open" }, messages: withEvent(messages, ACCEPTED), unread: 0 })),
  decline: (chatId, reason) =>
    changeChat(chatId, () => ({ phase: { type: "declined", by: "me", reason: reason?.trim() || null, askAgainAt: null }, unread: 0 })),
  cancelRequest: (chatId) => changeChat(chatId, () => ({ phase: { type: "cancelled", by: "me" } })),
  leave: (chatId) => changeChat(chatId, () => ({ phase: { type: "left", by: "me" }, unread: 0 })),
  block: (chatId) => blockChat(chatId, false),
  unblock(chatId) {
    const offer = findChat(chatId)?.offer;
    if (offer?.mine) changeChat(chatId, () => CLOSED);
    else if (offer) showOffer(offer.id);
  },
  report: (chatId) => blockChat(chatId, true),

  sendText(chatId, text, replyTo) {
    const trimmed = text.trim();
    if (!trimmed) return fail("empty");
    if (trimmed.length > MAX_TEXT) return fail("too long");
    const original = findChat(chatId)?.messages.find(({ id }) => id === replyTo);
    send(chatId, { type: "text", text: trimmed }, original ? { id: original.id, preview: previewOf(original) } : null, trimmed === "fail");
    return done;
  },
  async sendPhoto(chatId, picked) {
    const kept = keepPhoto(picked);
    if (!kept.ok) return kept;
    send(chatId, { type: "photo", photo: kept.value }, null);
    return done;
  },
  retry(chatId, messageId) {
    if (getState().status.offline) return changeMessage(chatId, messageId, { delivery: "waiting" });
    changeMessage(chatId, messageId, { delivery: "sending" });
    later(600, () => changeMessage(chatId, messageId, { delivery: "sent" }));
  },
  react(chatId, messageId, emoji) {
    const message = findChat(chatId)?.messages.find(({ id }) => id === messageId);
    if (!message) return;
    const theirs = message.reactions.filter(({ mine }) => !mine);
    changeMessage(chatId, messageId, { reactions: emoji ? [...theirs, { emoji, mine: true }] : theirs });
  },
  deleteMessage(chatId, messageId) {
    const message = findChat(chatId)?.messages.find(({ id }) => id === messageId);
    if (message?.delivery === "sent") {
      changeMessage(chatId, messageId, { content: { type: "deleted" }, replyTo: null, reactions: [] });
    } else {
      changeChat(chatId, ({ messages }) => ({ messages: messages.filter(({ id }) => id !== messageId) }));
    }
  },

  propose(chatId, terms) {
    const problem = termsProblem(terms);
    if (problem) return fail(problem);
    const before = findChat(chatId)?.trade ?? { state: "none" };
    const wasAgreed = before.state === "agreed" || before.state === "changed";
    const previous = before.state === "none" ? null : before.state === "changed" ? before.previous : before.terms;
    const id = newId("trade");
    const trade: Trade = {
      state: wasAgreed ? "changed" : "proposed",
      by: "me",
      id,
      terms,
      previous,
      changed: changedTerms(previous, terms),
    };
    changeChat(chatId, ({ messages }) => ({ trade, messages: withProposal(messages, terms) }));
    later(4000, () => changeChat(chatId, (chat) => (chat.trade === trade ? agreeTo(chat) : {})));
    return done;
  },
  agree(chatId, tradeId) {
    const trade = findChat(chatId)?.trade;
    const isOnScreen = trade?.state !== "none" && trade?.id === tradeId;
    if (!isOnScreen || trade?.by === "me") return fail("terms changed");
    changeChat(chatId, agreeTo);
    return done;
  },
  markDone: (chatId) =>
    changeChat(chatId, ({ trade }) => (trade.state === "agreed" ? { trade: { ...trade, state: "done" } } : {})),
  async addToCalendar(chatId) {
    const trade = findChat(chatId)?.trade;
    return trade && trade.state !== "none" && trade.terms.time !== null ? done : fail("no time");
  },
};

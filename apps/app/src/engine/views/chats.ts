import { batch, computed } from "@preact/signals-core";
import { KIND, kindOf, MAX_TEXT, OFFER_LIMITS, type ChatContent, type ChatMessage, type ReportReason, type TimelineItem, type Trade as CoreTrade } from "@vextr/core";
import { chatNote, nextStep, searchTextsOf, type Chat, type ChatList, type ChatOffer, type ChatPhase, type ChatRow, type ChatsModel, type Delivery, type MessageContent, type MessageRow, type Preview } from "@/model/chats";
import { readAmount } from "@/model/drafts";
import { sorted } from "@/model/list";
import type { Page } from "@/model/market";
import { done, fail } from "@/model/outcome";
import type { Reveal, RevealQuestion } from "@/model/reveal";
import { matches } from "@/model/search";
import type { Money } from "@/model/shared";
import { changedTerms, NO_TERMS, safetyTips, type Trade, type TradeTerms } from "@/model/trade";
import { isMine, newestAt, type OpenChat } from "../chatsState";
import type { Parts } from "../parts";
import { useValue, view, viewOf } from "../reactive";
import { rowId } from "../storage/tables";
import { avatarOf, COOLING_DOWN, statusOf, summaryOf, type OfferCards } from "./offerCards";

/** On its way for longer than anybody expects, in seconds. */
const LATE = 60;
/** What was not read before the end needs no answer any more. */
const IS_OVER: Readonly<Partial<Record<ChatPhase["type"], true>>> = { declined: true, cancelled: true, blocked: true, "offer ended": true };

type Shown = Pick<MessageRow, "id" | "mine" | "content" | "reactions"> & { readonly message: ChatMessage };

export function createChatsView({ state, offers, chatsState, chats: sending, photos, reveal, relays, reports, device, friends }: Parts, cards: OfferCards) {
  const { tables, minute } = state;
  const started = computed(() => [...chatsState.chats.value.values()].filter(({ state: { request } }) => request !== null));

  // Parts of a chat

  function offerOf({ row, isAuthor, pair }: OpenChat): ChatOffer {
    const own = offers.mineByPubkey.value.get(row.offer);
    const theirs = cards.theirs.value.get(pair.offer);
    const offer = own?.offer ?? theirs?.version.offer ?? row.snapshot;
    const id = isAuthor && own ? own.offer.id : pair.offer;
    return { ...summaryOf(offer), id, mine: isAuthor, status: theirs?.card.status ?? statusOf(offer, minute.value) };
  }

  const isFull = () => state.database.value?.health.value === "full";

  function deliveryOf({ message, sent }: OpenChat["messages"][number]): Delivery {
    if (sent) return "sent";
    if (isFull()) return "not saved";
    if (relays.isOffline.value) return "waiting";
    const isRefused = sending.failed.value.has(message.id) || (message.type === "file" && photos.failed.value.has(message.file.encryptedHash));
    if (isRefused) return "failed";
    return message.at < minute.value - LATE ? "late" : "sending";
  }

  function unsentOf(chat: OpenChat, types: readonly ChatContent["type"][]): Delivery | null {
    const unsent = chat.messages.findLast(({ message, sent }) => !sent && types.includes(message.type) && isMine(chat, message));
    return unsent ? deliveryOf(unsent) : null;
  }

  function phaseOf(chat: OpenChat, offer: ChatOffer): ChatPhase {
    const { row, isAuthor, messages, me, state: { phase, decided, request } } = chat;
    if (row.blocked) return { type: "blocked" };
    const by = decided?.from === me.pk ? "me" : "them";
    switch (phase) {
      case "accepted":
        return { type: "open" };
      case "declined":
        return {
          type: "declined",
          by,
          reason: (decided?.type === "decline" && decided.reason) || null,
          askAgainAt: by === "them" && decided ? decided.at + COOLING_DOWN : null,
        };
      case "cancelled":
      case "left":
        return { type: phase, by };
      default: {
        if (offer.status === "ended") return { type: "offer ended" };
        if (isAuthor) return { type: "asked me" };
        const sent = messages.find(({ message }) => message.id === request?.id);
        return { type: "asked them", delivery: sent ? deliveryOf(sent) : "sending" };
      }
    }
  }

  function tradeOf({ row, state: { trade, earlierTrades } }: OpenChat): Trade {
    if (!trade) return { state: "none" };
    const agreedBefore = earlierTrades.find(({ agreed }) => agreed);
    const previous = (agreedBefore ?? earlierTrades[0])?.trade ?? null;
    const step = trade.agreed ? (row.doneTrade === trade.id ? "done" : "agreed") : agreedBefore ? "changed" : "proposed";
    return { state: step, by: trade.by, id: trade.id, terms: trade.trade, previous, changed: changedTerms(previous, trade.trade) };
  }

  function questionOf({ messages, me, state: { reveal: known } }: OpenChat): RevealQuestion {
    const { open, refused, waiting } = known;
    if (open) return open.by === "me" ? { state: "you asked", fields: open.fields } : { state: "they asked", id: open.id, fields: open.fields };
    const lastAsk = messages.findLast(({ message }) => message.type === "reveal-ask")?.message;
    if (refused && lastAsk?.from === me.pk) return { state: "they declined" };
    return waiting ? { state: "waiting for theirs", fields: waiting.fields } : { state: "none" };
  }

  const chatOf = (chat: OpenChat): Chat => {
    const theirs = reveal.theirsOf(chat);
    const offer = offerOf(chat);
    const [phase, trade] = [phaseOf(chat, offer), tradeOf(chat)];
    const { identifiers: _, ...person } = theirs ?? { identifiers: [], name: null, photo: null, phone: null, npub: null };
    const shown: Reveal = { question: questionOf(chat), sent: chat.state.reveal.sent, theirs: theirs && person, friendship: reveal.friendshipOf(theirs) };
    return {
      id: chat.id,
      person: { avatar: avatarOf(chat.isAuthor ? chat.pair.request : chat.pair.offer), known: theirs && { name: theirs.name, photo: theirs.photo } },
      connections: cards.connectionsOf(chat.row.routes),
      offer,
      phase,
      trade,
      reveal: shown,
      next: phase.type === "open" ? nextStep(trade, shown) : null,
      safety: safetyTips(offer, offer.mine, trade.state === "none" ? NO_TERMS : trade.terms),
      unsent: { trade: unsentOf(chat, ["trade", "trade-ok"]), reveal: unsentOf(chat, ["reveal-ask", "reveal-ok"]) },
      unread: IS_OVER[phase.type] ? 0 : unreadIn(chat),
    };
  };

  // Messages

  function contentOf(item: TimelineItem, currentTrade: string | undefined): MessageContent {
    switch (item.type) {
      case "deleted":
        return { type: "deleted" };
      case "accepted":
      case "revealed":
        return { type: "event", event: item.type };
      case "proposed":
        return { type: "event", event: "proposed", terms: item.trade.trade };
      case "agreed":
        return { type: "event", event: "agreed", terms: item.trade.trade, isCurrent: item.trade.id === currentTrade };
      case "message": {
        const { message } = item;
        return message.type === "file" ? { type: "photo", photo: photos.photoOf(message.file) } : { type: message.type, text: message.text };
      }
    }
  }

  const shownIn = (chat: OpenChat): readonly Shown[] =>
    chat.state.timeline.map((item) => ({
      id: item.message.id,
      mine: isMine(chat, item.message),
      message: item.message,
      content: contentOf(item, chat.state.trade?.id),
      reactions: item.type === "message" ? item.reactions.map(({ from, emoji }) => ({ emoji, mine: from === chat.me.pk })) : [],
    }));

  function previewOf({ content, mine }: Shown): Preview | null {
    if (content.type === "event") return content.event === "revealed" ? { type: "revealed", mine } : null;
    return content.type === "request" || content.type === "text" ? { type: "text", text: content.text, mine } : { type: content.type, mine };
  }

  const messagesOf = viewOf((chatId: string): readonly MessageRow[] => {
    const chat = chatsState.chats.value.get(chatId);
    if (!chat) return [];
    const shown = shownIn(chat);
    const byId = new Map(shown.map((item) => [item.id, item]));
    const stored = new Map(chat.messages.map((item) => [item.message.id, item]));
    let day = "";
    return shown.map(({ id, mine, message, content, reactions }) => {
      const itsDay = new Date(message.at * 1000).toDateString();
      const startsDay = itsDay !== day;
      day = itsDay;
      const original = message.type === "text" && message.re ? byId.get(message.re) : undefined;
      const preview = original && previewOf(original);
      const own = stored.get(id);
      return {
        id,
        mine,
        at: message.at,
        startsDay,
        content,
        replyTo: original && preview && content.type !== "deleted" ? { id: original.id, preview } : null,
        reactions,
        delivery: mine && own && !(content.type === "event" && own.sent) ? deliveryOf(own) : null,
      };
    });
  });

  // List

  const COUNTED: readonly ChatContent["type"][] = ["request", "text", "file", "accept", "trade", "trade-ok", "reveal-ask", "reveal-ok"];
  const unreadIn = (chat: OpenChat) =>
    chat.messages.filter(({ message }) => !isMine(chat, message) && COUNTED.includes(message.type) && message.at > (chat.row.readUpTo ?? 0)).length;

  function rowOf(chat: OpenChat): ChatRow {
    const { id, person, connections, offer, unread, ...rest } = chatOf(chat);
    const preview = shownIn(chat).reduce<Preview | null>((last, shown) => previewOf(shown) ?? last, null);
    return {
      id,
      person,
      connections,
      offer,
      preview: preview ?? { type: "text", text: "", mine: true },
      at: newestAt(chat),
      unread,
      note: chatNote({ offer, ...rest }),
    };
  }
  const rows = view(() => sorted(started.value.map(rowOf), (a, b) => b.at - a.at));

  const listOf = viewOf((search: string): ChatList => {
    const found = rows.value.filter((row) => matches(search, searchTextsOf(row)));
    return {
      isLoading: false,
      requests: found.filter(({ note }) => note === "new request"),
      chats: found.filter(({ note }) => note !== "new request"),
      empty: found.length > 0 ? null : rows.value.length === 0 ? "no chats" : "nothing found",
    };
  });

  const pageOf = viewOf((id: string): Page<"chat", Chat> => {
    const chat = chatsState.chats.value.get(id);
    return chat?.state.request ? { state: "ready", chat: chatOf(chat) } : { state: "gone" };
  });

  const unsentIn = viewOf((chatId: string) => tables._unsent.get(chatId)?.text ?? "");

  // Actions

  const find = (id: string) => chatsState.chats.peek().get(id);
  /** `make` gets the id of the request that everything in a chat belongs to. */
  function say(chatId: string, make: (chat: OpenChat, request: string) => ChatContent | null) {
    const chat = find(chatId);
    const content = chat?.state.request && make(chat, chat.state.request.id);
    if (content) sending.say(chatId, content);
  }

  /** For them it ends like any other chat. Nothing they write after that arrives. */
  function close(chatId: string) {
    batch(() => {
      model.leave(chatId);
      model.decline(chatId, null);
      model.cancelRequest(chatId);
      tables.chat.change(chatId, { blocked: true });
    });
  }

  function blockOffer(offer: string, reason: ReportReason | null) {
    const chat = chatsState.byOffer.peek().get(offer);
    batch(() => {
      tables.mark.put(rowId(offer), { offer, hidden: true, reported: reason !== null });
      if (reason) reports.report(offer, reason);
      if (chat) close(chat.id);
    });
  }

  /** With every chat in which they proved who they are. */
  function blockFriend(friend: Parameters<typeof friends.setBlocked>[0]) {
    const { identifier } = friend;
    batch(() => {
      for (const chat of chatsState.chats.peek().values()) if (identifier && reveal.theirsOf(chat)?.identifiers.includes(identifier)) close(chat.id);
      friends.setBlocked(friend, true);
    });
  }

  const model: ChatsModel = {
    useChats: (search) => useValue(listOf(search)),
    useChat: (id) => useValue(pageOf(id)),
    useMessages: (chatId) => useValue(messagesOf(chatId)),
    markRead(chatId) {
      const chat = find(chatId);
      if (!chat || unreadIn(chat) === 0) return;
      tables.chat.change(chatId, { readUpTo: newestAt(chat) });
    },
    useUnsent: (chatId) => useValue(unsentIn(chatId)),
    setUnsent(chatId, text) {
      if (text) tables._unsent.put(chatId, { text });
      else tables._unsent.remove(chatId);
    },

    accept: (chatId) => say(chatId, ({ isAuthor, state: { phase } }, re) => (isAuthor && phase === "requested" ? { type: "accept", re } : null)),
    decline: (chatId, reason) =>
      say(chatId, ({ isAuthor, state: { phase } }, re) =>
        isAuthor && phase === "requested" ? { type: "decline", re, reason: reason?.trim().slice(0, MAX_TEXT) ?? "" } : null,
      ),
    cancelRequest: (chatId) => say(chatId, ({ isAuthor, state: { phase } }, re) => (!isAuthor && phase === "requested" ? { type: "cancel", re } : null)),
    leave: (chatId) => say(chatId, ({ state: { phase } }, re) => (phase === "accepted" ? { type: "leave", re } : null)),
    block(chatId) {
      const chat = find(chatId);
      const proven = (chat && reveal.theirsOf(chat)?.identifiers) ?? [];
      batch(() => {
        close(chatId);
        for (const identifier of proven) blockFriend({ peer: "", identifier });
      });
    },
    unblock(chatId) {
      const chat = find(chatId);
      if (chat?.isAuthor) tables.chat.change(chatId, { blocked: false });
      else if (chat) cards.showAgain(chat.pair.offer);
    },
    report(chatId, reason) {
      const chat = find(chatId);
      if (chat?.isAuthor) close(chatId);
      else if (chat) blockOffer(chat.pair.offer, reason);
    },

    sendText(chatId, text, replyTo) {
      const trimmed = text.trim();
      if (!trimmed) return fail("empty");
      if (trimmed.length > MAX_TEXT) return fail("too long");
      if (isFull()) return fail("no room");
      say(chatId, () => ({ type: "text", text: trimmed, re: replyTo }));
      return done;
    },
    async sendPhoto(chatId, picked) {
      if (isFull()) return fail("no room");
      const added = await photos.add(picked);
      if (!added.ok) return added;
      say(chatId, () => ({ type: "file", file: added.value }));
      return done;
    },
    retry(chatId, messageId) {
      const message = find(chatId)?.messages.find((item) => item.message.id === messageId)?.message;
      if (message?.type === "file") photos.retryUpload(message.file.encryptedHash);
      sending.retry(messageId);
    },
    react(chatId, messageId, emoji) {
      say(chatId, (chat) => {
        if (emoji) return { type: "reaction", re: messageId, emoji };
        const mine = chat.messages.flatMap(({ message }) => (message.type === "reaction" && message.re === messageId && isMine(chat, message) ? [message.id] : []));
        return mine.length > 0 ? { type: "delete", ids: mine, kind: KIND.reaction } : null;
      });
    },
    deleteMessage(chatId, messageId) {
      const stored = find(chatId)?.messages.find(({ message }) => message.id === messageId);
      if (!stored) return;
      if (stored.message.type === "file") photos.discard([stored.message.file]);
      if (!stored.sent && !sending.sending.peek().has(messageId)) sending.drop(messageId);
      else say(chatId, () => ({ type: "delete", ids: [messageId], kind: kindOf(stored.message) }));
    },

    propose(chatId, terms) {
      const trade = readTerms(terms);
      if (typeof trade === "string") return fail(trade);
      say(chatId, (chat, re) => ({ type: "trade", re, n: chat.state.nextTrade, trade }));
      return done;
    },
    agree(chatId, tradeId) {
      const trade = find(chatId)?.state.trade;
      if (trade?.id !== tradeId || trade.by === "me") return fail("terms changed");
      if (!trade.agreed) say(chatId, () => ({ type: "trade-ok", re: tradeId }));
      return done;
    },
    markDone(chatId) {
      const trade = find(chatId)?.state.trade;
      if (trade?.agreed) tables.chat.change(chatId, { doneTrade: trade.id });
    },
    async addToCalendar(chatId, title) {
      const { time = null, place = null } = find(chatId)?.state.trade?.trade ?? {};
      if (time === null) return fail("no time");
      const result = await device.addToCalendar({ title, place, at: time }).catch(() => "unavailable" as const);
      return result === "added" ? done : fail(result);
    },
  };

  return {
    model,
    rows,
    blockOffer,
    blockFriend,
    /** Nothing in it is unread any more. */
    isOver(chatId: string): boolean {
      const chat = find(chatId);
      return chat !== undefined && IS_OVER[phaseOf(chat, offerOf(chat)).type] === true;
    },
    /** Messages in all chats. */
    unread: computed(() => rows.value.reduce((count, { unread }) => count + unread, 0)),
    /** Messages that wait for a connection. */
    queued: computed(() => started.value.reduce((count, chat) => count + sending.unsent(chat).length, 0)),
  };
}
export type ChatsView = ReturnType<typeof createChatsView>;

/** The terms as they are sent, or what is wrong with them. */
function readTerms({ price, sats, rate, place, time, payments }: TradeTerms): CoreTrade | "empty" | "place too long" | "invalid amount" {
  const where = place?.trim() || null;
  if (price === null && sats === null && !where && time === null && payments.length === 0) return "empty";
  if (where && where.length > OFFER_LIMITS.place) return "place too long";
  const amounts = [readMoney(price), readMoney(rate)] as const;
  if (amounts.includes(undefined) || (sats !== null && !(Number.isSafeInteger(sats) && sats > 0))) return "invalid amount";
  return { price: amounts[0] ?? null, sats, rate: amounts[1] ?? null, place: where, time, payments };
}

/** Undefined when it is not an amount. */
function readMoney(money: Money | null): Money | null | undefined {
  if (!money) return null;
  const amount = readAmount(money.amount);
  return amount === null ? undefined : { ...money, amount };
}

import { batch, computed } from "@preact/signals-core";
import { MAX_TEXT, OFFER_LIMITS, type ChatContent, type ChatMessage, type Trade as CoreTrade } from "@vextr/core";
import { chatNote, nextStep, type Chat, type ChatList, type ChatOffer, type ChatPhase, type ChatRow, type ChatsModel, type Delivery, type MessageContent, type MessageRow, type Preview } from "@/model/chats";
import { readAmount } from "@/model/drafts";
import { sorted } from "@/model/list";
import type { Page } from "@/model/market";
import { done, fail } from "@/model/outcome";
import type { Reveal, RevealQuestion } from "@/model/reveal";
import { matches } from "@/model/search";
import type { Money } from "@/model/shared";
import { changedTerms, NO_TERMS, safetyTips, type Trade, type TradeTerms } from "@/model/trade";
import { isMine, type OpenChat } from "../chatsState";
import type { Parts } from "../parts";
import { useValue, view, viewOf } from "../reactive";
import { avatarOf, COOLING_DOWN, statusOf, summaryOf, type OfferCards } from "./offerCards";

type Shown = { readonly id: string; readonly mine: boolean; readonly message: ChatMessage; readonly content: MessageContent };

export function createChatsView({ state, offers, chatsState, chats: sending, photos, reveal, relays, device }: Parts, cards: OfferCards) {
  const { tables, minute } = state;
  const started = computed(() => [...chatsState.chats.value.values()].filter(({ state: { request } }) => request !== null));

  // Parts of a chat

  function offerOf({ row, isAuthor, pair }: OpenChat): ChatOffer {
    const own = offers.mineByPubkey.value.get(row.offer);
    const id = isAuthor && own ? own.offer.id : pair.offer;
    const status = own ? statusOf(own.offer, minute.value) : (cards.theirs.value.get(pair.offer)?.card.status ?? statusOf(row.snapshot, minute.value));
    return { ...summaryOf(row.snapshot), id, mine: isAuthor, status };
  }

  function deliveryOf({ message, sent }: OpenChat["messages"][number]): Delivery {
    if (sent) return "sent";
    if (relays.isOffline.value) return "waiting";
    const isRefused = sending.failed.value.has(message.id) || (message.type === "file" && photos.failed.value.has(message.file.encryptedHash));
    return isRefused ? "failed" : "sending";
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
      connections: chat.row.routes.map(cards.connectionOf),
      offer,
      phase,
      trade,
      reveal: shown,
      next: phase.type === "open" ? nextStep(trade, shown) : null,
      safety: safetyTips(offer, offer.mine, trade.state === "none" ? NO_TERMS : trade.terms),
    };
  };

  // Messages

  /** What can be seen in a chat, oldest first, with one line for each thing that was decided. */
  function shownIn(chat: OpenChat): readonly Shown[] {
    const all = sorted(chat.messages.map(({ message }) => message), (a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    const deleted = new Set(all.flatMap((message) => (message.type === "delete" ? message.ids.map((id) => `${message.from} ${id}`) : [])));
    const approvals = new Set([chat.state.trade, ...chat.state.earlierTrades].flatMap((trade) => (trade?.agreed ? [trade.id] : [])));
    let hasRevealed = false;
    const contentOf = (message: ChatMessage): MessageContent | null => {
      switch (message.type) {
        case "request":
        case "text":
          return deleted.has(`${message.from} ${message.id}`) ? { type: "deleted" } : { type: message.type, text: message.text };
        case "file":
          return deleted.has(`${message.from} ${message.id}`) ? { type: "deleted" } : { type: "photo", photo: photos.photoOf(message.file) };
        case "accept":
          return { type: "event", event: "accepted" };
        case "trade-ok":
          return approvals.delete(message.re) ? { type: "event", event: "agreed" } : null;
        case "reveal-ok": {
          if (isMine(chat, message) || hasRevealed) return null;
          hasRevealed = true;
          return { type: "event", event: "revealed" };
        }
        default:
          return null;
      }
    };
    return all.flatMap((message) => {
      const content = contentOf(message);
      return content ? [{ id: message.id, mine: isMine(chat, message), message, content }] : [];
    });
  }

  function previewOf({ content, mine }: Shown): Preview | null {
    if (content.type === "event") return null;
    return content.type === "request" || content.type === "text" ? { type: "text", text: content.text, mine } : { type: content.type, mine };
  }

  const messagesOf = viewOf((chatId: string): readonly MessageRow[] => {
    const chat = chatsState.chats.value.get(chatId);
    if (!chat) return [];
    const shown = shownIn(chat);
    const byId = new Map(shown.map((item) => [item.id, item]));
    const reactions = new Map(chat.state.timeline.map((item) => [item.message.id, item.reactions]));
    const stored = new Map(chat.messages.map((item) => [item.message.id, item]));
    let day = "";
    return shown.map(({ id, mine, message, content }) => {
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
        reactions: (reactions.get(id) ?? []).map(({ from, emoji }) => ({ emoji, mine: from === chat.me.pk })),
        delivery: mine && own && content.type !== "event" ? deliveryOf(own) : null,
      };
    });
  });

  // List

  const COUNTED: readonly ChatContent["type"][] = ["request", "text", "file", "accept", "trade", "trade-ok", "reveal-ask", "reveal-ok"];
  const unreadIn = (chat: OpenChat) =>
    chat.messages.filter(({ message }) => !isMine(chat, message) && COUNTED.includes(message.type) && message.at > (chat.row.readUpTo ?? 0)).length;

  function rowOf(chat: OpenChat): ChatRow {
    const { id, person, connections, offer, ...rest } = chatOf(chat);
    const last = shownIn(chat).findLast(({ content }) => content.type !== "event");
    return {
      id,
      person,
      connections,
      offer,
      preview: (last && previewOf(last)) ?? { type: "text", text: "", mine: true },
      at: chat.messages.reduce((latest, { message }) => Math.max(latest, message.at), 0),
      unread: chat.row.blocked ? 0 : unreadIn(chat),
      note: chatNote({ offer, ...rest }),
    };
  }
  const rows = view(() => sorted(started.value.map(rowOf), (a, b) => b.at - a.at));

  const listOf = viewOf((search: string): ChatList => {
    const found = rows.value.filter(({ offer, person, preview }) =>
      matches(search, [offer.title, offer.text, person.known?.name ?? "", preview.type === "text" ? preview.text : ""]),
    );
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

  // Actions

  const find = (id: string) => chatsState.chats.peek().get(id);
  /** `make` gets the id of the request that everything in a chat belongs to. */
  function say(chatId: string, make: (chat: OpenChat, request: string) => ChatContent | null) {
    const chat = find(chatId);
    const content = chat?.state.request && make(chat, chat.state.request.id);
    if (content) sending.say(chatId, content);
  }

  const model: ChatsModel = {
    useChats: (search) => useValue(listOf(search)),
    useChat: (id) => useValue(pageOf(id)),
    useMessages: (chatId) => useValue(messagesOf(chatId)),
    markRead(chatId) {
      const chat = find(chatId);
      if (!chat || unreadIn(chat) === 0) return;
      tables.chat.change(chatId, { readUpTo: chat.messages.reduce((latest, { message }) => Math.max(latest, message.at), 0) });
    },

    accept: (chatId) => say(chatId, ({ isAuthor, state: { phase } }, re) => (isAuthor && phase === "requested" ? { type: "accept", re } : null)),
    decline: (chatId, reason) =>
      say(chatId, ({ isAuthor, state: { phase } }, re) =>
        isAuthor && phase === "requested" ? { type: "decline", re, reason: reason?.trim().slice(0, MAX_TEXT) ?? "" } : null,
      ),
    cancelRequest: (chatId) => say(chatId, ({ isAuthor, state: { phase } }, re) => (!isAuthor && phase === "requested" ? { type: "cancel", re } : null)),
    leave: (chatId) => say(chatId, ({ state: { phase } }, re) => (phase === "accepted" ? { type: "leave", re } : null)),
    block(chatId) {
      batch(() => {
        model.leave(chatId);
        model.decline(chatId, null);
        model.cancelRequest(chatId);
        tables.chat.change(chatId, { blocked: true });
      });
    },

    sendText(chatId, text, replyTo) {
      const trimmed = text.trim();
      if (!trimmed) return fail("empty");
      if (trimmed.length > MAX_TEXT) return fail("too long");
      say(chatId, () => ({ type: "text", text: trimmed, re: replyTo }));
      return done;
    },
    async sendPhoto(chatId, picked) {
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
        return mine.length > 0 ? { type: "delete", ids: mine } : null;
      });
    },
    deleteMessage(chatId, messageId) {
      const stored = find(chatId)?.messages.find(({ message }) => message.id === messageId);
      if (!stored) return;
      if (!stored.sent && !sending.sending.peek().has(messageId)) sending.drop(messageId);
      else say(chatId, () => ({ type: "delete", ids: [messageId] }));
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
    /** Chats with something new. */
    unread: computed(() => rows.value.filter(({ unread }) => unread > 0).length),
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

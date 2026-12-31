import { batch, computed, signal } from "@preact/signals-core";
import {
  bytesToHex,
  checkRequest,
  DAY,
  hasPass,
  HOUR,
  openWrap,
  parseBody,
  parseChatMessage,
  parseFriendMessage,
  parsePointer,
  parseReport,
  storeBody,
  unixNow,
  type ChatMessage,
  type ChatPair,
  type FriendMessage,
  type Hex,
  type KeyPair,
  type NostrEvent,
  type OwnKey,
  type Report,
  type Rumor,
  type SyncPosition,
  type WrapHandlers,
  type WrapSource,
} from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { ChatsState } from "./chatsState";
import { prospectOf } from "./hellos";
import { dayOf, MAX_NEW_OFFERS, type OffersState } from "./offersState";
import type { State } from "./state";
import { rowId } from "./storage/tables";

/** What a key is read for. */
type Purpose =
  | { readonly type: "inbox"; readonly own: OwnKey }
  | { readonly type: "circle" }
  | { readonly type: "body"; readonly offers: ReadonlySet<Hex> }
  | { readonly type: "my offer" }
  | { readonly type: "my request"; readonly offer: Hex };

/** Stores a message. "too early" when it cannot be judged before another one arrives. */
type Apply = () => void | "too early";

type Source = WrapSource & { readonly pair: KeyPair; readonly purpose: Purpose };

const FLUSH_DELAY = 150;
const MAX_WAITING = 100;
/** Before a request is accepted. */
const MAX_MESSAGES = 20;
/** Messages to one key that arrived before the one they belong to. */
const MAX_EARLY = 100;
/** Of one offer in one month. */
const MAX_REPORTS = 10;
/** Of strangers to one key. Kept, because they may be in my contacts later. */
const MAX_HELLOS = 2000;
const CHAT_LIFETIME = 100 * DAY;
/** There is a position for every key on every relay. Two days are read again anyway, so an old one is good enough. */
const POSITION_STEP = 6 * HOUR;

/** Reads wraps from relays and stores what is in them. */
export function createIntake(
  state: State,
  { mine, mineByPubkey, bodies }: OffersState,
  { chats, messagesOf }: ChatsState,
  onMessage: (chatId: string, message: ChatMessage) => void,
) {
  const { tables, settings, keys, readers, identities, minute, trusted, network } = state;

  const inboxes = computed((): readonly { readonly own: OwnKey; readonly key: KeyPair }[] =>
    (["qr", ...identities.value.map(({ identifier }) => identifier)] as const).map((own) => ({ own, key: keys.discovery(own) })),
  );

  /** The most important first, because a relay may not take all keys. */
  const sources = computed((): readonly Source[] => {
    const isRecent = (at: number) => at > minute.value - CHAT_LIFETIME;
    const started = [...chats.value.values()].filter(({ isAuthor, row, messages }) => !isAuthor && !row.blocked && isRecent(messages.at(-1)?.message.at ?? 0));
    const claims = new Map<Hex, { readonly offers: Set<Hex>; readonly relays: Set<string>; readonly pair: KeyPair }>();
    for (const { key, relays, offer } of bodies.value) {
      const claim = claims.get(key.pk) ?? { offers: new Set(), relays: new Set(), pair: key };
      claim.offers.add(offer);
      for (const relay of relays) claim.relays.add(relay);
      claims.set(key.pk, claim);
    }
    return [
      ...started.map(({ me, pair, messages }) => ({
        ...sourceOf(me, messages.flatMap(({ message }) => (message.type === "request" ? message.relays : []))),
        purpose: { type: "my request", offer: pair.offer } as const,
      })),
      ...[...mine.value.values()]
        .filter(({ offer }) => isRecent(offer.expiresAt))
        .map(({ offer, generations }) => ({
          ...sourceOf(keys.offer(offer.id), [...offer.relays, ...generations.flatMap(({ relays }) => relays)]),
          purpose: { type: "my offer" } as const,
        })),
      ...[...readers.value.values()].map(({ circle, relays }) => ({ ...sourceOf(circle.key, relays), purpose: { type: "circle" } as const })),
      ...[...claims.values()].map(({ pair, relays, offers }) => ({ ...sourceOf(pair, relays), purpose: { type: "body", offers } as const })),
    ];
  });

  const sourceOf = (pair: KeyPair, relays: Iterable<string>) => ({ pair, key: pair.pk, relays: trusted([...new Set(relays)]) });

  const purposes = computed(
    () =>
      new Map<Hex, { readonly key: KeyPair; readonly purpose: Purpose }>([
        ...inboxes.value.map(({ own, key }) => [key.pk, { key, purpose: { type: "inbox", own } }] as const),
        ...sources.value.map(({ pair, purpose }) => [pair.pk, { key: pair, purpose }] as const),
      ]),
  );

  // What arrived is collected and written together, so that thousands of offers do not draw the screen thousands of times.

  let waiting: (() => void)[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Told after a flush, when it is known whether another message in it has already ended the chat. */
  let news: { readonly chatId: string; readonly message: ChatMessage }[] = [];
  /** Counted once per flush. */
  let counts = new Map<string, number>();
  /** Only in memory, because anyone can write to a discovery key, and to an offer after reading it. */
  let early: { readonly to: Hex; readonly from: Hex; readonly apply: () => void }[] = [];
  /** By relay and key, without the hash of a row id, because relays are asked about thousands of keys. */
  const positions = new Map<string, { readonly latest: SyncPosition; readonly stored: SyncPosition | undefined }>();
  const newPositions = new Map<string, SyncPosition & { readonly relay: string; readonly key: Hex }>();
  const opened = new Set<string>();
  /** Changes with every flush, because `positions` is no signal. */
  const flushes = signal(0);
  /** Circles that no relay has answered for yet, on any day. */
  const unreadCircles = computed(() => {
    void flushes.value;
    const isRead = ({ key, relays }: Source) => relays.length === 0 || relays.some((relay) => readPositions().has(`${relay} ${key}`));
    return sources.value.filter((source) => source.purpose.type === "circle" && !isRead(source)).length;
  });
  /** Keys that a relay answered for since the last `expect`. */
  const answered = new Set<Hex>();
  const isCaughtUp = signal(false);

  function later(apply: () => void) {
    waiting.push(apply);
    if (waiting.length >= MAX_WAITING) flush();
    else flushSoon();
  }

  function flushSoon() {
    timer ??= setTimeout(flush, FLUSH_DELAY);
  }

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    const applying = waiting;
    waiting = [];
    counts = countOffers();
    batch(() => {
      for (const apply of applying) apply();
      const retried = early;
      early = [];
      for (const { apply } of retried) apply();
      // Together with the messages, so a position is never on the disk before them.
      for (const position of newPositions.values()) tables._cursor.put(rowId(position.relay, position.key), position);
      newPositions.clear();
      flushes.value++;
      // Together with `flushes`, or everything would look read just before the offers in a new circle are asked for.
      // Without an account there are no keys.
      isCaughtUp.value =
        state.root.peek() !== null &&
        inboxes.peek().every(({ key }) => answered.has(key.pk)) &&
        sources.peek().every(({ relays, key }) => relays.length === 0 || answered.has(key));
    });
    for (const { chatId, message } of news.splice(0)) onMessage(chatId, message);
  }

  function countOffers() {
    const found = new Map<string, number>();
    for (const { circle, sentAt } of tables._arrival.rows().values()) {
      const key = `${circle} ${dayOf(sentAt)}`;
      found.set(key, (found.get(key) ?? 0) + 1);
    }
    return found;
  }

  /** False when there are too many. */
  function count(key: string, limit: number, before = 0): boolean {
    const next = (counts.get(key) ?? before) + 1;
    if (next <= limit) counts.set(key, next);
    return next <= limit;
  }

  function onEvent(wrap: NostrEvent) {
    const to = wrap.tags.find(([name]) => name === "p")?.[1] ?? "";
    const known = purposes.value.get(to);
    if (!known) return;
    const now = unixNow();
    const { rumor, error } = openWrap(secp, wrap, known.key, now);
    const apply = rumor && prepare(known.key, known.purpose, rumor);
    // Read again after the next start, when the clock of this device may be right.
    if (error === "expired" || (rumor && !apply && rumor.created_at > now + HOUR)) return;
    const id = rowId(wrap.id);
    opened.add(id);
    const store = () => {
      if (rumor && apply?.() === "too early") keepEarly({ to, from: rumor.pubkey, apply: store });
      else tables._wrap.put(id, { at: unixNow() });
    };
    later(store);
  }

  function keepEarly(message: (typeof early)[number]) {
    const toSame = early.filter(({ to }) => to === message.to);
    const isFull = toSame.length >= MAX_EARLY || toSame.filter(({ from }) => from === message.from).length >= MAX_MESSAGES;
    if (!isFull) early.push(message);
  }

  /** The slow part happens now, so a relay cannot send faster than this device reads. */
  function prepare(key: KeyPair, purpose: Purpose, rumor: Rumor): Apply | null {
    const now = unixNow();
    switch (purpose.type) {
      case "inbox": {
        const message = parseFriendMessage(secp, rumor, key);
        return message && (() => storeHello(purpose.own, message, rumor));
      }
      case "circle": {
        const reader = readers.value.get(key.pk);
        const arrival = reader && parsePointer(secp, rumor, reader, now);
        if (!arrival || mineByPubkey.value.has(arrival.offerPubkey)) return null;
        const { offerPubkey, body, sentAt } = arrival;
        const stored = { sk: bytesToHex(body.key.sk), pk: body.key.pk, relays: body.relays, expiresAt: body.expiresAt };
        return () => storeArrival(offerPubkey, key.pk, stored, sentAt);
      }
      case "body": {
        const report = parseReport(rumor, now);
        if (report) return purpose.offers.has(report.offer) ? () => storeReport(report) : null;
        const event = purpose.offers.has(rumor.pubkey) ? parseBody(rumor, rumor.pubkey, key.pk, now) : null;
        if (!event) return null;
        return () => {
          const before = tables._version.get(rowId(rumor.pubkey)) ?? null;
          tables._version.put(rowId(rumor.pubkey), { ...storeBody(before, event), offer: rumor.pubkey, seenAt: before?.seenAt ?? Date.now() });
        };
      }
      case "my offer":
        return prepareMessage({ offer: key.pk, request: rumor.pubkey }, rumor);
      case "my request":
        return prepareMessage({ offer: purpose.offer, request: key.pk }, rumor);
    }
  }

  function storeReport(report: Report): void | "too early" {
    const { month } = report.pass;
    const passKeys = settings.local.get("passKeys") ?? {};
    const modulus = passKeys[month];
    const isNewMonth = Object.keys(passKeys).every((known) => known < month);
    if (!modulus) return isNewMonth ? "too early" : undefined;
    // Before it may wait, or made-up reports would leave no room for real ones.
    if (!hasPass(report, modulus)) return;
    const id = rowId(report.offer);
    const stored = tables._version.get(id);
    if (!stored) return "too early";
    const reports = stored.reports ?? [];
    const sameMonth = reports.filter((other) => other.month === month);
    if (sameMonth.length >= MAX_REPORTS || sameMonth.some(({ key }) => key === report.key)) return;
    tables._version.change(id, { reports: [...reports, { key: report.key, month, reason: report.reason, at: report.at }] });
  }

  function storeHello(inbox: OwnKey, message: FriendMessage, rumor: Rumor): void | "too early" {
    const prospect = prospectOf(state, inbox, rumor.pubkey, message);
    if (prospect === "nothing") return "too early";
    const id = rowId(inbox, rumor.pubkey, message.type);
    const before = tables._hello.get(id);
    if (before ? before.rumor.created_at < rumor.created_at : prospect === "expected" || hellosTo(inbox) < MAX_HELLOS) tables._hello.put(id, { inbox, rumor });
  }
  const hellosTo = (own: OwnKey) => [...tables._hello.rows().values()].filter(({ inbox }) => inbox === own).length;

  type StoredBody = Parameters<typeof tables._arrival.put>[1]["body"];
  function storeArrival(offer: Hex, circle: Hex, body: StoredBody, sentAt: number) {
    const id = rowId(offer, circle, body.pk);
    const before = tables._arrival.get(id);
    if (before ? before.sentAt >= sentAt : !count(`${circle} ${dayOf(sentAt)}`, MAX_NEW_OFFERS)) return;
    tables._arrival.put(id, { offer, circle, body, sentAt });
  }

  function prepareMessage(pair: ChatPair, rumor: Rumor): Apply | null {
    const message = parseChatMessage(rumor, pair);
    if (!message) return null;
    const chatId = rowId(pair.offer, pair.request);
    const own = mineByPubkey.value.get(pair.offer);
    const isRequest = own !== undefined && message.type === "request" && message.from === pair.request;
    const route = isRequest ? checkRequest(secp, state.requiredRoot(), message.proof, pair.request, own, network.value) : null;
    if (isRequest && !route) return null;
    return () => {
      const id = rowId(message.id);
      const chat = tables.chat.get(chatId);
      if (chat?.blocked) return;
      // Another device of mine was faster. What nobody has read there is still news here.
      if (tables.message.get(id)) return void (message.at > (chat?.readUpTo ?? 0) && news.push({ chatId, message }));
      // Until a valid request came from the same key, it is a stranger.
      if (own && !chat && !isRequest) return "too early";
      const known = messagesOf.value.get(chatId) ?? [];
      const isAccepted = !own || known.some((other) => other.message.type === "accept" && other.message.from === pair.offer);
      if (!isAccepted && !count(chatId, MAX_MESSAGES, known.length)) return;
      tables.message.put(id, { chat: chatId, message });
      if (own && route && message.type === "request") {
        tables.chat.put(chatId, { ...pair, snapshot: own.offer, relays: message.relays, routes: [route] });
      }
      news.push({ chatId, message });
    };
  }

  function readPositions() {
    if (positions.size === 0) {
      for (const { relay, key, at, missingBefore } of tables._cursor.rows().values()) {
        positions.set(`${relay} ${key}`, { latest: { at, missingBefore }, stored: { at, missingBefore } });
      }
    }
    return positions;
  }

  const handlers: WrapHandlers = {
    cursor: {
      get: (relay, key) => readPositions().get(`${relay} ${key}`)?.latest,
      set(relay, key, position) {
        const id = `${relay} ${key}`;
        const stored = readPositions().get(id)?.stored;
        const isNew = !stored || stored.missingBefore !== position.missingBefore || position.at > stored.at + POSITION_STEP;
        positions.set(id, { latest: position, stored: isNew ? position : stored });
        if (isNew) newPositions.set(id, { relay, key, ...position });
        answered.add(key);
        flushSoon();
      },
    },
    isKnown: (id) => opened.has(rowId(id)) || tables._wrap.get(rowId(id)) !== undefined,
    onEvent,
  };

  return {
    inboxes,
    sources,
    handlers,
    flush,
    /** Every key was read from at least one relay. False again when what arrived brings new keys. */
    isCaughtUp,
    unreadCircles,
    /** Everything is asked for again. */
    expect() {
      answered.clear();
      isCaughtUp.value = false;
    },
    forget() {
      clearTimeout(timer);
      timer = undefined;
      waiting = [];
      news = [];
      early = [];
      positions.clear();
      newPositions.clear();
      opened.clear();
      answered.clear();
      isCaughtUp.value = false;
    },
  };
}
export type Intake = ReturnType<typeof createIntake>;

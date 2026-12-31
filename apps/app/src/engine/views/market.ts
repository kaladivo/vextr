import { batch, computed, effect, signal } from "@preact/signals-core";
import { MAX_TEXT, proveRequest } from "@vextr/core";
import { activeFilters, applyFilters, knownFilters, noFilters, type Filters } from "@/model/filters";
import { crowdOf, toRows, type Crowd, type HiddenCircle, type HiddenOffer, type Market, type MarketEmpty, type MarketModel, type OfferDetail, type OfferFooter, type Page, type SetupCard } from "@/model/market";
import { fail, succeed } from "@/model/outcome";
import type { Parts } from "../parts";
import { until, useValue, view, viewOf } from "../reactive";
import { preferencesOf } from "../settings";
import { rowId, type StoredRoute } from "../storage/tables";
import type { ChatsView } from "./chats";
import { circleOf, type OfferCards, type TheirOffer } from "./offerCards";

const FIRST_LOAD = 15_000;
const REFRESH = 10_000;

export function createMarket(parts: Parts, cards: OfferCards, { blockOffer }: ChatsView) {
  const { device, state, offers, chats, relays, intake, directories, notices, prices } = parts;
  const { tables, settings, people, peopleByIdentifier } = state;
  const { visible, theirs, mine } = cards;

  const filters = computed((): Filters => {
    const saved = settings.local.get("filters");
    return saved ? knownFilters(saved) : noFilters(preferencesOf(settings.shared.get("preferences")).currency);
  });

  /** Offers that came later wait until the user asks for them, so that the list does not jump. */
  const shownUntil = signal(Number.POSITIVE_INFINITY);
  const isLoading = signal(true);
  const isRefreshing = signal(false);
  const shown = computed(() => visible.value.filter(({ seenAt }) => seenAt <= shownUntil.value).map(({ card }) => card));
  const arrived = computed(() => visible.value.filter(({ seenAt, card }) => seenAt > shownUntil.value && card.status === "active").length);
  const showNew = () => {
    shownUntil.value = Date.now();
  };

  // Crowds

  const contactIds = (circles: ReadonlySet<string>) =>
    new Set(
      [...circles].flatMap((circle) => {
        const route = state.readers.value.get(circle)?.route;
        return route?.via === "contact" ? [peopleByIdentifier.value.get(route.identifier)?.id ?? ""] : [];
      }),
    );
  const crowded = view(() => contactIds(offers.crowded.value));
  const capped = view(() => contactIds(offers.capped.value));

  const found = (wanted: Filters) => applyFilters(shown.value, wanted, prices.rateOf);
  const matching = computed(() => found(filters.value));

  function emptyReason(): MarketEmpty {
    if (shown.value.some(({ status }) => status === "active")) return "all filtered";
    if (relays.isOffline.value) return "offline";
    if (isLoading.value) return "loading";
    return people.value.some(({ friend, connects }) => friend || connects) || state.clubs.value.length > 0 ? "no offers" : "no people";
  }

  const market = view((): Market => ({
    rows: toRows(matching.value, crowded.value, capped.value),
    count: matching.value.length,
    empty: matching.value.length === 0 ? emptyReason() : null,
    newOffers: arrived.value,
    refreshing: isRefreshing.value,
    active: activeFilters(filters.value),
  }));

  const matchesOf = viewOf((wanted: Filters) => found(wanted).length);

  const crowdOfPerson = viewOf((personId: string): Crowd | null => {
    const inCrowd = shown.value.flatMap((offer) => {
      const connection = crowdOf(offer, crowded.value);
      return connection?.person.id === personId && offer.status === "active" ? [{ offer, connection }] : [];
    });
    const [first] = inCrowd;
    if (!first) return null;
    return {
      person: { id: first.connection.person.id, name: first.connection.person.name },
      offers: inCrowd.map(({ offer }) => offer),
      isCapped: capped.value.has(first.connection.circle),
      leftOut: state.peopleById.value.get(personId)?.leftOut ?? false,
    };
  });

  // One offer

  function footerOf({ card: { id, status }, hidden }: TheirOffer): OfferFooter {
    const { chatId, askAgainAt } = cards.talkAbout(id);
    if (chatId) return { state: "talking", chatId };
    if (hidden) return { state: "hidden" };
    if (status !== "active") return { state: status };
    return askAgainAt === null ? { state: "can request" } : { state: "cooling down", until: askAgainAt };
  }

  const offerPage = viewOf((id: string): Page<"offer", OfferDetail> => {
    const own = mine.value.find(({ card }) => card.id === id);
    if (own) {
      const { images, expiresAt } = own.own.offer;
      return { state: "ready", offer: { ...own.card, photos: images.map(parts.photos.photoOf), endsAt: expiresAt, footer: { state: "mine" } } };
    }
    const offer = theirs.value.get(id);
    if (offer) return { state: "ready", offer: { ...offer.card, photos: offer.photos, endsAt: offer.endsAt, footer: footerOf(offer) } };
    return { state: isLoading.value ? "loading" : "gone" };
  });

  const hiddenCircles = view((): readonly HiddenCircle[] =>
    cards.hiddenCircles.value.map((connection) => ({
      connection,
      offers: [...theirs.value.values()].filter(({ card }) => cards.isHidden(card) && card.connections.some((item) => circleOf(item) === circleOf(connection))).length,
    })),
  );

  const hiddenOffers = view((): readonly HiddenOffer[] =>
    [...theirs.value.values()].flatMap(({ card, hidden, reported }) => (hidden && card.status === "active" ? [{ offer: card, reported }] : [])),
  );

  /** Everything that can be hidden: the circles I read, by their id on the screen. */
  const routes = computed(() => {
    const all: StoredRoute[] = [...state.readers.value.values()].map(({ route }) => route);
    return new Map(all.map((route) => [circleOf(cards.connectionOf(route)), route]));
  });

  // Setup

  const setup = view((): SetupCard | null => {
    const lookup = directories.lookup.value;
    if (lookup.state === "running" || lookup.state === "waiting") {
      return { type: "lookup", done: lookup.done, total: lookup.total, isWaiting: lookup.state === "waiting" };
    }
    const hasPeople = people.value.some(({ friend, connects }) => friend || connects);
    const [hasOffers, hasChats] = [mine.value.length > 0, tables.chat.rows().size > 0];
    const cardsDue: readonly (readonly [Exclude<SetupCard["type"], "lookup">, boolean])[] = [
      ["bring people", !hasPeople],
      ["recovery key", !settings.shared.get("isRecoveryKeySaved") && (hasPeople || hasOffers || hasChats)],
      ["notifications", notices.access.value === "not asked" && (hasOffers || hasChats)],
      ["first offer", !hasOffers],
    ];
    const dismissed = settings.local.get("dismissed") ?? [];
    const [due] = cardsDue.find(([type, isDue]) => isDue && !dismissed.includes(type)) ?? [];
    return due ? { type: due } : null;
  });

  const model: MarketModel = {
    useMarket: () => useValue(market),
    useFilters: () => useValue(filters),
    setFilters: (next) => settings.local.set("filters", next),
    useMatches: (wanted) => useValue(matchesOf(wanted)),
    async refresh() {
      if (isRefreshing.peek()) return;
      isRefreshing.value = true;
      intake.expect();
      relays.reconnect();
      await until(() => intake.isCaughtUp.value, REFRESH);
      batch(() => {
        showNew();
        isRefreshing.value = false;
      });
    },
    showNew,

    useCrowd: (personId) => useValue(crowdOfPerson(personId)),
    useOffer: (id) => useValue(offerPage(id)),
    save: (id, saved) => tables.mark.put(rowId(id), { offer: id, saved }),
    hide: (id, hidden) => (hidden ? tables.mark.put(rowId(id), { offer: id, hidden }) : cards.showAgain(id)),
    block: (id) => blockOffer(id, false),
    report: (id) => blockOffer(id, true),
    useHiddenOffers: () => useValue(hiddenOffers),
    useHiddenCircles: () => useValue(hiddenCircles),
    hideCircle(circle, hidden) {
      const route = routes.peek().get(circle) ?? tables.hiddenCircle.get(rowId(circle))?.route;
      if (route) tables.hiddenCircle.put(rowId(circle), { route, hidden });
    },

    request(offerId, text) {
      const trimmed = text.trim();
      if (!trimmed) return fail("empty");
      if (trimmed.length > MAX_TEXT) return fail("too long");
      const offer = theirs.peek().get(offerId);
      const { chatId, askAgainAt } = cards.talkAbout(offerId);
      if (chatId) return fail("already talking");
      if (offer?.hidden) return fail("hidden");
      if (askAgainAt !== null) return fail("cooling down");
      const { pk: request } = state.keys.request(offerId);
      const proof = offer?.card.status === "active" ? proveRequest(offer.received, request) : null;
      if (!offer || !proof) return fail("offer ended");
      const id = rowId(offerId, request);
      batch(() => {
        tables.chat.put(id, {
          offer: offerId,
          request,
          snapshot: offer.version.offer,
          relays: offer.version.offer.relays,
          routes: offer.received.readers.map(({ route }) => route),
        });
        chats.say(id, { type: "request", text: trimmed, relays: state.offerRelays.value, proof });
      });
      relays.follow();
      return succeed(id);
    },

    useSetup: () => useValue(setup),
    dismissSetup() {
      const card = setup.peek();
      if (card && card.type !== "lookup") settings.local.set("dismissed", [...(settings.local.get("dismissed") ?? []), card.type]);
    },
  };

  return {
    model,
    arrived,
    /** The first load goes straight to the list. When the system started the app, nobody sees it, so what is new still counts. */
    start() {
      const startedAt = Date.now();
      shownUntil.value = Number.POSITIVE_INFINITY;
      isLoading.value = true;
      let hasStopped = false;
      void until(() => intake.isCaughtUp.value, FIRST_LOAD).then(() => {
        if (hasStopped) return;
        batch(() => {
          isLoading.value = false;
          shownUntil.value = device.isActive() ? Date.now() : startedAt;
        });
      });
      const stop = effect(() => {
        // An empty list has nothing that could jump.
        if (!isLoading.value && relays.isUpToDate() && arrived.value > 0 && !matching.value.some(({ mine: isMine }) => !isMine)) showNew();
      });
      return () => {
        hasStopped = true;
        stop();
      };
    },
  };
}
export type MarketView = ReturnType<typeof createMarket>;

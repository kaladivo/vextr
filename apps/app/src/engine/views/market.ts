import { batch, computed, effect, signal } from "@preact/signals-core";
import { fitsChat, isMutual, MAX_TEXT, proveRequest } from "@vextr/core";
import { activeFilters, applyFilters, knownFilters, noFilters, type Filters } from "@/model/filters";
import { crowdOf, toRows, type Crowd, type HiddenCircle, type HiddenOffer, type Market, type MarketEmpty, type MarketModel, type OfferDetail, type OfferFooter, type Page, type SetupCard } from "@/model/market";
import { fail, succeed } from "@/model/outcome";
import type { Parts } from "../parts";
import { until, useValue, view, viewOf } from "../reactive";
import { preferencesOf } from "../settings";
import { rowId, type StoredRoute } from "../storage/tables";
import type { ChatsView } from "./chats";
import { circleOf, type OfferCards, type TheirOffer } from "./offerCards";

/** Without anything new, for example because a relay is dead. */
const LOADING_PAUSE = 15_000;
const REFRESH = 10_000;

export function createMarket(parts: Parts, cards: OfferCards, { blockOffer }: ChatsView) {
  const { device, state, offers, chats, relays, intake, directories, reports, notices, prices } = parts;
  const { tables, settings, people, peopleByIdentifier } = state;
  const { visible, theirs, mine } = cards;

  const isMyClub = (circle: string | null) => state.clubs.value.some((club) => state.clubCircle(club).key.pk === circle);
  const filters = computed((): Filters => {
    const saved = settings.local.get("filters");
    return saved ? knownFilters({ ...saved, club: isMyClub(saved.club) ? saved.club : null }) : noFilters(preferencesOf(settings.shared.get("preferences")).currency);
  });

  /** Offers that came later wait until the user asks for them, so that the list does not jump. */
  const shownAt = signal(0);
  const isLoading = signal(true);
  const isHeld = signal(false);
  const shownUntil = computed(() => (isLoading.value && !isHeld.value ? Number.POSITIVE_INFINITY : shownAt.value));
  const isRefreshing = signal(false);
  const shown = computed(() => visible.value.filter(({ seenAt }) => seenAt <= shownUntil.value).map(({ card }) => card));
  const arrived = computed(() => visible.value.filter(({ seenAt, card }) => seenAt > shownUntil.value && card.status === "active").length);
  const showNew = () => {
    shownAt.value = Date.now();
  };

  // Loading can take minutes and goes on in the background, where only what comes from now on is new.
  device.onActive((isActive) => {
    if (!isActive && isLoading.peek() && !isHeld.peek()) showNew();
  });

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
    if (state.clubs.value.length > 0 || people.value.some(({ friend, connects }) => connects || (friend && isMutual(friend)))) return "no offers";
    return people.value.some(({ friend }) => friend) ? "waiting for friends" : "no people";
  }

  const market = view((): Market => ({
    rows: toRows(matching.value, crowded.value, capped.value),
    count: matching.value.length,
    empty: matching.value.length === 0 ? emptyReason() : null,
    newOffers: arrived.value,
    loading: isLoading.value && !relays.isOffline.value,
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

  function footerOf({ card: { id, status }, hiddenBy }: TheirOffer): OfferFooter {
    const { chatId, askAgainAt } = cards.talkAbout(id);
    if (chatId) return { state: "talking", chatId };
    if (hiddenBy) return { state: "hidden", by: hiddenBy };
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
    [...theirs.value.values()].flatMap(({ card, hiddenBy }) => (hiddenBy && card.status === "active" ? [{ offer: card, by: hiddenBy }] : [])),
  );

  const reachOf = viewOf(reports.reachOf);

  /** Everything that can be hidden: the circles I read, by their id on the screen. */
  const routes = computed(() => {
    const all: StoredRoute[] = [...state.readers.value.values()].map(({ route }) => route);
    return new Map(all.map((route) => [circleOf(cards.connectionOf(route)), route]));
  });

  // Setup

  const setup = view((): SetupCard | null => {
    const lookup = directories.lookup.value;
    if (lookup.state === "running" || lookup.state === "waiting") {
      return { type: "lookup", state: lookup.state, done: lookup.done, total: lookup.total, moreAt: null };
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
    if (lookup.state === "limit reached" && (!due || due === "first offer")) {
      return { type: "lookup", state: lookup.state, done: lookup.done, total: lookup.total, moreAt: lookup.moreAt };
    }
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
    hold(next) {
      if (next && shownUntil.peek() === Number.POSITIVE_INFINITY) showNew();
      isHeld.value = next;
    },

    useCrowd: (personId) => useValue(crowdOfPerson(personId)),
    useOffer: (id) => useValue(offerPage(id)),
    save: (id, saved) => tables.mark.put(rowId(id), { offer: id, saved }),
    hide: (id, hidden) => (hidden ? tables.mark.put(rowId(id), { offer: id, hidden }) : cards.showAgain(id)),
    block: (id) => blockOffer(id, null),
    report: blockOffer,
    useReportReach: (id) => useValue(reachOf(id)),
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
      if (offer?.hiddenBy) return fail("hidden");
      if (askAgainAt !== null) return fail("cooling down");
      const me = state.keys.request(offerId);
      const request = me.pk;
      const proof = offer?.card.status === "active" ? proveRequest(offer.received, me, state.network.peek().friends) : null;
      if (!offer || !proof) return fail("offer ended");
      const content = { type: "request", text: trimmed, relays: state.offerRelays.peek(), proof } as const;
      if (!fitsChat(content, request, { offer: offerId, request })) return fail("too long");
      const id = rowId(offerId, request);
      batch(() => {
        tables.chat.put(id, {
          offer: offerId,
          request,
          snapshot: offer.version.offer,
          relays: offer.version.offer.relays,
          routes: offer.received.readers.map(({ route }) => route),
        });
        chats.say(id, content);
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
    /** Null while they load, because until then nobody knows how many are new. */
    arrived: computed(() => (isLoading.value ? null : arrived.value)),
    /** The first load and a new circle go straight to the list, but what came while nobody looked still counts as new. */
    start() {
      shownAt.value = Date.now();
      let hasStopped = false;
      const isComplete = () => intake.isCaughtUp.value && intake.unreadCircles.value === 0;
      const stored = () => tables._arrival.rows().size + tables._version.rows().size;
      async function untilLoaded(): Promise<void> {
        const before = stored();
        if ((await until(isComplete, LOADING_PAUSE)) || hasStopped || stored() === before) return;
        return untilLoaded();
      }
      async function load() {
        isLoading.value = true;
        await untilLoaded();
        if (hasStopped) return;
        batch(() => {
          if (device.isActive() && !isHeld.peek()) showNew();
          isLoading.value = false;
        });
      }
      void load();
      const stops = [
        effect(() => {
          if (intake.unreadCircles.value > 0 && !isLoading.peek()) void load();
        }),
        effect(() => {
          // An empty list has nothing that could jump. A moment later, so that the notifications see that something arrived.
          if (!isLoading.value && arrived.value > 0 && !matching.value.some(({ mine: isMine }) => !isMine)) queueMicrotask(showNew);
        }),
      ];
      return () => {
        hasStopped = true;
        for (const stop of stops) stop();
      };
    },
  };
}
export type MarketView = ReturnType<typeof createMarket>;

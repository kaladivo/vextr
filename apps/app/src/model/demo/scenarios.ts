import { noFilters } from "../filters";
import type { HiddenBy } from "../market";
import type { Id, Photo } from "../shared";
import { chats, longConversation } from "./data/chats";
import { FOLLOWS } from "./data/follows";
import { avatar, DAY, HOUR, MINUTE, now, photo } from "./data/make";
import { brokenNetwork, network, offlineNetwork } from "./data/network";
import { manyOffers, myOffers, newOffers, offers, taxiOffers } from "./data/offers";
import { ADDRESS_BOOK, FEW_PEOPLE, MANY_PEOPLE, PEOPLE, through } from "./data/people";
import type { DemoState, StoredChat, StoredOffer } from "./state";

export const MY_NPUB = `npub1demotereza${"0".repeat(44)}4xw2`;

const picture = (id: Id): Photo => ({ id, width: 640, height: 480, blurhash: photo("boots").blurhash });

const FINE = { offline: false, queued: 0, storage: "fine", wrongClock: false, blocked: null } as const;

/** Somebody who has just opened the app for the first time. */
const newcomer = (): DemoState => ({
  status: FINE,
  session: { state: "ready" },
  camera: "not asked",
  openedNotice: null,
  unsent: {},
  verification: { step: "number", sending: false, problem: null, sendAgainAt: null },
  countries: null,
  contacts: "not asked",
  people: [],
  blocked: [],
  addressBook: ADDRESS_BOOK,
  questions: [],
  lookup: { state: "none" },
  nostr: { state: "signed out", extension: "not here", problem: null },
  follows: { state: "loading" },
  privateLists: { access: "open", linky: "not asked" },
  myCode: { state: "needs name" },
  filters: noFilters("CZK"),
  offers: [],
  arriving: [],
  hiddenCircles: [],
  crowded: new Set(),
  capped: new Set(),
  isLoading: false,
  refreshing: false,
  setup: ["bring people", "recovery key", "notifications", "first offer"].map((type) => ({ type })) as DemoState["setup"],
  myOffers: [],
  drafts: {},
  chats: [],
  clubs: [],
  me: { name: null, photo: null, phones: [], nostr: null },
  isBackedUp: false,
  notifications: {
    access: "not asked",
    isOn: false,
    types: { friends: true, requests: true, messages: true, trades: true, reveals: true, offers: false, ending: true },
    canBeLate: true,
  },
  waking: { distributors: [], chosen: null, lastWake: null },
  preferences: { appearance: "system", currency: "CZK", language: "system" },
  about: { version: "0.1.0 (demo)" },
  network: network(),
  rate: "known",
  photos: {
    "asks-first": { photo: picture("asks-first"), loaded: { state: "asks first", server: "photos.at-home.example" } },
    gone: { photo: picture("gone"), loaded: { state: "failed", reason: "gone" } },
    loading: { photo: picture("loading"), loaded: { state: "loading" } },
  },
});

function withChats(others: readonly StoredOffer[], talks: readonly StoredChat[]): readonly StoredOffer[] {
  const chatOf = new Map(talks.map(({ id, offer }) => [offer.id, id]));
  return others.map((offer) => ({ ...offer, chatId: chatOf.get(offer.id) ?? null }));
}

/** An account that is in use. */
function full(): DemoState {
  const mine = myOffers();
  const talks = chats(offers(), mine);

  return {
    ...newcomer(),
    camera: "allowed",
    verification: { step: "verified", number: "+420 777 000 200" },
    contacts: "ready",
    people: PEOPLE,
    blocked: [{ id: "blocked-1", name: "Pavel z burzy" }],
    questions: [
      { type: "new key", id: "question-eva", friend: { id: "marek", name: "Marek Šimek" }, source: "phone" },
      { type: "late code", id: "question-late", name: "Terka z práce" },
    ],
    lookup: { state: "finished", onVextr: PEOPLE.filter(({ friend }) => friend?.sources.includes("phone")), connecting: PEOPLE.filter(({ connects }) => connects).length },
    nostr: { state: "signed in", via: "signer", npub: MY_NPUB },
    follows: { state: "ready", all: FOLLOWS },
    myCode: {
      state: "ready",
      name: "Terka",
      link: "https://vextr.example/friend#own-1",
      expiresAt: now() + DAY,
    },
    offers: [...withChats(offers(), talks), ...taxiOffers()],
    arriving: newOffers(),
    crowded: new Set(["contact-taxi"]),
    setup: [{ type: "recovery key" }],
    myOffers: mine,
    chats: talks,
    clubs: [
      { id: "club-bitcoiners", name: "Brno Bitcoin klub", link: "https://vextr.example/club#bitcoiners" },
      { id: "club-cyclists", name: "Cyklo Vysočina", link: "https://vextr.example/club#cyclists" },
    ],
    me: {
      name: "Tereza Malá",
      photo: photo("tereza"),
      phones: [
        { id: "phone-1", number: "+420 777 000 200", verified: true, isMain: true },
        { id: "phone-2", number: "+421 900 000 200", verified: false, isMain: false },
      ],
      nostr: { npub: MY_NPUB, via: "signer", isReachable: true, isElsewhere: false },
    },
    notifications: {
      access: "allowed",
      isOn: true,
      types: { friends: true, requests: true, messages: true, trades: true, reveals: true, offers: false, ending: true },
      canBeLate: true,
    },
    waking: { distributors: [{ id: "sunup", name: "Sunup" }, { id: "ntfy", name: "ntfy" }], chosen: "sunup", lastWake: now() - 2 * HOUR },
  };
}

function many(): DemoState {
  const state = full();
  const [longest, ...others] = state.chats.filter(({ phase }) => phase.type === "open") as [StoredChat, ...StoredChat[]];
  const copies = Array.from({ length: 200 }, (_, i): StoredChat => {
    const chat = others[i % others.length] as StoredChat;
    const id = `${chat.id}-${i}`;
    return { ...chat, id, person: { ...chat.person, avatar: avatar(id) } };
  });
  return {
    ...state,
    waking: { distributors: [{ id: "google", name: "Google" }], chosen: "google", lastWake: now() - 2 * HOUR },
    people: MANY_PEOPLE,
    offers: [...manyOffers(1500), ...taxiOffers()],
    capped: new Set(["contact-taxi"]),
    chats: [{ ...longest, messages: longConversation(2000) }, ...copies],
  };
}

function trouble(): DemoState {
  const state = full();
  const failed = (id: "bike" | "lamp", reason: "offline" | "damaged") => ({ photo: photo(id), loaded: { state: "failed", reason } }) as const;
  return {
    ...state,
    status: { ...state.status, storage: "full" },
    network: brokenNetwork(),
    rate: "unknown",
    questions: [
      { type: "confirm again", id: "question-phone", reason: "somebody else", source: "phone", value: "+420 777 000 200" },
      { type: "confirm again", id: "question-nostr", reason: "runs out", source: "nostr", value: MY_NPUB },
    ],
    lookup: { state: "verify again" },
    follows: { state: "failed", reason: "no answer" },
    myCode: { state: "expired", name: "Terka", link: "https://vextr.example/friend#own-1", expiresAt: now() - MINUTE },
    me: { ...state.me, nostr: { npub: MY_NPUB, via: "signer", isReachable: false, isElsewhere: false } },
    photos: { ...state.photos, bike: failed("bike", "offline"), lamp: failed("lamp", "damaged") },
    hiddenCircles: [through.contact("taxi")],
  };
}

/** Offers and chats that somebody hid, reported and blocked, and an offer that others reported. */
function hidden(): DemoState {
  const state = full();
  const [first, second, third] = state.offers.filter(({ chatId, status }) => !chatId && status === "active");
  const talk = state.chats.find(({ id }) => id === "open");
  const isBlocked = (offerId: Id) => offerId === talk?.offer.id;
  const hiddenBy = (offer: StoredOffer): HiddenBy | null => {
    if (offer === second) return "my report";
    if (offer === third) return { count: 3, reason: "scam" };
    return offer === first || isBlocked(offer.id) ? "me" : null;
  };
  return {
    ...state,
    offers: state.offers.map((offer) => ({
      ...offer,
      hiddenBy: hiddenBy(offer),
      chatId: isBlocked(offer.id) ? null : offer.chatId,
    })),
    chats: state.chats.map((chat) => (chat === talk ? { ...chat, phase: { type: "blocked" }, unread: 0 } : chat)),
    hiddenCircles: [through.contact("taxi")],
  };
}

const servers = (secondAnswers: boolean) => [
  { name: "one.directory.example", answers: true },
  { name: "two.directory.example", answers: secondAnswers },
  { name: "verifier.example", answers: true },
];

const lookingUp = (): DemoState => ({
  ...newcomer(),
  camera: "allowed",
  verification: { step: "verified", number: "+420 777 000 200" },
  contacts: "limited",
  people: ADDRESS_BOOK.map((person) => ({ ...person, leftOut: ["taxi", "boss", "person-43"].includes(person.id) })),
  lookup: { state: "running", done: 184, total: 248, servers: servers(true) },
  setup: [{ type: "notifications" }, { type: "recovery key" }],
  me: { name: null, photo: null, phones: [{ id: "phone-1", number: "+420 777 000 200", verified: true, isMain: true }], nostr: null },
});

const restoring = (step: Extract<DemoState["session"], { state: "restoring" }>["step"]): DemoState => ({
  ...full(),
  session: { state: "restoring", step },
});

export const foundIn = ({ people, myOffers: mine, chats: talks }: DemoState) => ({
  type: "found" as const,
  friends: people.filter(({ friend }) => friend && !friend.isWaiting).length,
  offers: mine.filter(({ status }) => status !== "ended").length,
  chats: talks.length,
});

/** Each stays as it is until the user does something. */
export const SCENARIOS = {
  market: full,
  welcome: () => ({ ...newcomer(), session: { state: "none" } }),
  opening: () => ({ ...newcomer(), session: { state: "opening" } }),
  restore: () => restoring({ type: "searching" }),
  "restore-found": () => restoring(foundIn(full())),
  "restore-nothing": () => restoring({ type: "nothing yet" }),
  "restore-unreachable": () => restoring({ type: "unreachable" }),
  "restore-contacts": () => ({ ...restoring({ type: "review contacts" }), people: PEOPLE }),
  new: newcomer,
  web: () => ({
    ...newcomer(),
    contacts: "no address book",
    nostr: { state: "signed out", extension: "ready", problem: null },
    notifications: { ...newcomer().notifications, canBeLate: false },
    waking: null,
  }),
  denied: () => ({
    ...newcomer(),
    camera: "denied",
    contacts: "denied",
    notifications: { ...newcomer().notifications, access: "denied" },
  }),
  lookup: lookingUp,
  "lookup-waiting": () => ({
    ...lookingUp(),
    lookup: { state: "waiting", done: 184, total: 248, servers: servers(false) },
  }),
  "lookup-limit": () => ({
    ...lookingUp(),
    lookup: { state: "limit reached", done: 184, total: 248, isMine: true, moreAt: now() + 9 * HOUR },
  }),
  "lookup-busy": () => ({
    ...lookingUp(),
    lookup: { state: "limit reached", done: 0, total: 248, isMine: false, moreAt: now() + 9 * HOUR },
  }),
  quiet: () => ({
    ...full(),
    people: FEW_PEOPLE,
    questions: [],
    lookup: { state: "finished", onVextr: FEW_PEOPLE.filter(({ friend }) => friend?.sources.includes("phone")), connecting: 2 },
    follows: { state: "none" },
    myCode: { state: "used", name: "Terka", friend: { id: "kuba", name: "Kuba z lezení" } },
    offers: [],
    arriving: [],
    crowded: new Set(),
    setup: [{ type: "first offer" }],
    myOffers: [],
    chats: [],
    clubs: [],
    isBackedUp: false,
  }),
  "nostr-locked": () => ({ ...full(), privateLists: { access: "not opened", linky: "not asked" } }),
  "nostr-opening": () => ({ ...full(), follows: { state: "loading" }, privateLists: { access: "opening", linky: "not asked" } }),
  loading: () => ({
    ...full(),
    isLoading: true,
    offers: [],
    arriving: [],
    myOffers: [],
    chats: [],
    setup: [],
    follows: { state: "loading" },
    rate: "loading",
  }),
  many,
  offline: () => ({
    ...full(),
    status: { ...FINE, offline: true, queued: 2 },
    network: offlineNetwork(),
    arriving: [],
    follows: { state: "failed", reason: "offline" },
  }),
  "offline-empty": () => ({
    ...newcomer(),
    status: { ...FINE, offline: true },
    contacts: "none found",
    network: offlineNetwork(),
    rate: "unknown",
    people: FEW_PEOPLE,
  }),
  trouble,
  rules: () => ({ ...full(), session: { state: "rules" } }),
  hidden,
  notice: () => ({ ...full(), openedNotice: { type: "message", chatId: "open" } }),
  "other-tab": () => ({ ...full(), status: { ...FINE, blocked: "other tab" } }),
  "app-too-old": () => ({ ...full(), status: { ...FINE, blocked: "app too old" } }),
  "storage-failed": () => ({ ...newcomer(), status: { ...FINE, blocked: "storage failed" } }),
  "private-window": () => ({
    ...newcomer(),
    status: { ...FINE, storage: "temporary" },
    contacts: "no address book",
    nostr: { state: "signed out", extension: "missing", problem: null },
  }),
} as const satisfies Record<string, () => DemoState>;

export type Scenario = keyof typeof SCENARIOS;

export const isScenario = (name: string): name is Scenario => name in SCENARIOS;

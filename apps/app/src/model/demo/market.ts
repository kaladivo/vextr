import { MAX_TEXT } from "@vextr/core";
import { activeFilters, applyFilters, type Filters } from "../filters";
import { sorted } from "../list";
import { crowdOf, toRows, type Crowd, type HiddenCircle, type HiddenOffer, type Market, type MarketEmpty, type MarketModel, type OfferCard, type OfferDetail, type OfferFooter, type Page, type SetupCard } from "../market";
import { fail, succeed } from "../outcome";
import type { Connection, Id } from "../shared";
import { chatOffer, newMessage, NOTHING_SHOWN } from "./data/chats";
import { newId, now } from "./data/make";
import { answerRequest, blockOffer, showOffer } from "./chats";
import { rateOf } from "./prices";
import type { DemoState, StoredOffer } from "./state";
import { getState, later, update, useDemo, wait } from "./store";

const AGES = ["today", "this week", "last week", "weeks", "older"] as const;
const ageOf = ({ age }: OfferCard) => AGES.indexOf(age.unit) + (age.unit === "weeks" ? age.count / 100 : 0);

const isHiddenBy = (circles: DemoState["hiddenCircles"], { connections }: OfferCard) =>
  circles.length > 0 && connections.every((item) => item.via !== "unproven" && circles.some((hidden) => circleOf(hidden) === item.circle));

const circleOf = (connection: Connection) => (connection.via === "unproven" ? null : connection.circle);

function visible({ offers, myOffers, hiddenCircles }: DemoState): readonly OfferCard[] {
  const others = offers.filter((offer) => !offer.hiddenBy && !isHiddenBy(hiddenCircles, offer));
  return sorted<OfferCard>([...myOffers, ...others], (a, b) => ageOf(a) - ageOf(b));
}

const found = (state: DemoState, filters: Filters) => applyFilters(visible(state), filters, rateOf(state));

function emptyReason({ isLoading, status, people, clubs }: DemoState, all: readonly OfferCard[]): MarketEmpty {
  if (isLoading) return "loading";
  if (all.some((offer) => offer.status === "active")) return "all filtered";
  if (status.offline) return "offline";
  if (clubs.length > 0 || people.some(({ friend, connects }) => friend?.isWaiting === false || connects)) return "no offers";
  return people.some(({ friend }) => friend) ? "waiting for friends" : "no people";
}

function marketList(state: DemoState): Market {
  const offers = found(state, state.filters);
  return {
    rows: toRows(offers, state.crowded, state.capped),
    count: offers.length,
    empty: offers.length === 0 ? emptyReason(state, visible(state)) : null,
    newOffers: state.arriving.length,
    loading: false,
    refreshing: state.refreshing,
    active: activeFilters(state.filters),
  };
}

function crowd(state: DemoState, personId: Id): Crowd | null {
  const inCrowd = visible(state).flatMap((offer) => {
    const connection = crowdOf(offer, state.crowded);
    return connection?.person.id === personId && offer.status === "active" ? [{ offer, connection }] : [];
  });
  const [first] = inCrowd;
  if (!first) return null;
  return {
    person: first.connection.person,
    offers: inCrowd.map(({ offer }) => offer),
    isCapped: state.capped.has(first.connection.circle),
    leftOut: state.people.some(({ id, leftOut }) => id === personId && leftOut),
  };
}

function footer({ chatId, status, coolingDownUntil, hiddenBy }: StoredOffer): OfferFooter {
  if (hiddenBy && !chatId) return { state: "hidden", by: hiddenBy };
  if (status !== "active") return { state: status };
  if (coolingDownUntil) return { state: "cooling down", until: coolingDownUntil };
  return chatId ? { state: "talking", chatId } : { state: "can request" };
}

function offerPage(state: DemoState, id: Id): Page<"offer", OfferDetail> {
  if (state.isLoading) return { state: "loading" };
  const mine = state.myOffers.find((offer) => offer.id === id);
  if (mine) return { state: "ready", offer: { ...mine, footer: { state: "mine" } } };
  const offer = [...state.offers, ...state.arriving].find((item) => item.id === id);
  return offer ? { state: "ready", offer: { ...offer, footer: footer(offer) } } : { state: "gone" };
}

const hiddenOffers = ({ offers }: DemoState): readonly HiddenOffer[] =>
  offers.flatMap((offer) => (offer.hiddenBy && offer.status === "active" ? [{ offer, by: offer.hiddenBy }] : []));

const hiddenCircles = ({ hiddenCircles: circles, offers }: DemoState): readonly HiddenCircle[] =>
  circles.map((connection) => ({
    connection,
    offers: offers.filter((offer) => isHiddenBy([connection], offer)).length,
  }));

function setup({ lookup, setup: cards, isBackedUp }: DemoState): SetupCard | null {
  if (lookup.state === "running" || lookup.state === "waiting") {
    return { type: "lookup", state: lookup.state, done: lookup.done, total: lookup.total, moreAt: null };
  }
  const due = cards.find(({ type }) => type !== "recovery key" || !isBackedUp) ?? null;
  if (lookup.state !== "limit reached" || (due && due.type !== "first offer")) return due;
  return { type: "lookup", state: lookup.state, done: lookup.done, total: lookup.total, moreAt: lookup.moreAt };
}

export const changeOffer = (id: Id, change: Partial<StoredOffer>) =>
  update(({ offers }) => ({ offers: offers.map((offer) => (offer.id === id ? { ...offer, ...change } : offer)) }));

export const market: MarketModel = {
  useMarket: () => useDemo(marketList),
  useFilters: () => useDemo(({ filters }) => filters),
  setFilters: (filters) => update({ filters }),
  useMatches: (filters) => useDemo((state: DemoState, wanted: Filters) => found(state, wanted).length, filters),
  async refresh() {
    update({ refreshing: true });
    await wait(1200);
    update({ refreshing: false });
  },
  showNew: () => update(({ offers, arriving }) => ({ offers: [...arriving, ...offers], arriving: [] })),
  hold: () => {},

  useCrowd: (personId) => useDemo(crowd, personId),
  useOffer: (id) => useDemo(offerPage, id),
  save: (id, saved) => changeOffer(id, { saved }),
  hide(id, hidden) {
    if (hidden) changeOffer(id, { hiddenBy: "me" });
    else showOffer(id);
  },
  block: (id) => blockOffer(id, "me"),
  report: (id) => blockOffer(id, "my report"),
  useReportReach: () => "others",
  useHiddenOffers: () => useDemo(hiddenOffers),
  useHiddenCircles: () => useDemo(hiddenCircles),
  hideCircle(circle, hidden) {
    update(({ hiddenCircles: circles, offers }) => {
      const others = circles.filter((connection) => circleOf(connection) !== circle);
      const connection = offers.flatMap(({ connections }) => connections).find((item) => circleOf(item) === circle);
      return { hiddenCircles: hidden && connection ? [...others, connection] : others };
    });
  },

  request(offerId, text) {
    const { offers, status } = getState();
    const offer = offers.find(({ id }) => id === offerId);
    if (!text.trim()) return fail("empty");
    if (text.length > MAX_TEXT) return fail("too long");
    if (!offer || offer.status !== "active") return fail("offer ended");
    if (offer.coolingDownUntil && offer.coolingDownUntil > now()) return fail("cooling down");
    if (offer.chatId) return fail("already talking");
    if (offer.hiddenBy) return fail("hidden");
    const id = newId("chat");
    const delivery = status.offline ? "waiting" : "sending";
    update(({ chats }) => ({
      chats: [
        {
          id,
          person: { avatar: offer.avatar, known: null },
          connections: offer.connections,
          offer: chatOffer(offer),
          phase: { type: "asked them", delivery },
          trade: { state: "none" },
          reveal: NOTHING_SHOWN,
          messages: [newMessage([], { mine: true, content: { type: "request", text: text.trim() }, delivery })],
          unread: 0,
        },
        ...chats,
      ],
    }));
    changeOffer(offerId, { chatId: id });
    if (!status.offline) later(1000, () => answerRequest(id));
    return succeed(id);
  },

  useSetup: () => useDemo(setup),
  dismissSetup: () => update(({ setup: cards }) => ({ setup: cards.slice(1) })),
};

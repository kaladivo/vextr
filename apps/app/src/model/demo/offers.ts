import { OFFER_LIFETIME } from "@vextr/core";
import { hasReceivers, type AudienceFacts, type MyOffer, type MyOfferCard, type MyOffers, type OffersModel } from "../offers";
import type { Page } from "../market";
import type { Id } from "../shared";
import { now } from "./data/make";
import { rowOf } from "./chats";
import { reach } from "./people";
import type { DemoState, StoredMyOffer } from "./state";
import { getState, later, update, useDemo } from "./store";

function cardOf(state: DemoState, offer: StoredMyOffer): MyOfferCard {
  const { chats, clubs } = state;
  const { photos: _, audience, ...rest } = offer;
  const isForNobody = offer.status === "active" && !hasReceivers(audience, audienceFacts(state));
  return {
    ...rest,
    publishing: isForNobody ? { state: "nobody yet" } : offer.publishing,
    audience: { to: audience.to, clubs: clubs.filter(({ id }) => audience.clubs.includes(id)).map(({ id, name }) => ({ circle: id, name })) },
    newRequests: chats.filter((chat) => chat.offer.id === offer.id && chat.phase.type === "asked me").length,
  };
}

function myOffers(state: DemoState): MyOffers {
  const cards = state.myOffers.map((offer) => cardOf(state, offer));
  const having = (status: MyOfferCard["status"]) => cards.filter((card) => card.status === status);
  return { active: having("active"), paused: having("paused"), ended: having("ended") };
}

function myOffer(state: DemoState, id: Id): Page<"offer", MyOffer> {
  const offer = state.myOffers.find((item) => item.id === id);
  if (!offer) return { state: state.isLoading ? "loading" : "gone" };
  const talks = state.chats.filter((chat) => chat.offer.id === id).map(rowOf);
  const isNew = ({ note }: (typeof talks)[number]) => note === "new request";
  return {
    state: "ready",
    offer: {
      ...cardOf(state, offer),
      photos: offer.photos,
      chats: [...talks.filter(isNew), ...talks.filter((row) => !isNew(row))],
    },
  };
}

export function audienceFacts(state: DemoState): AudienceFacts {
  const { people, clubs, network } = state;
  const friends = people.filter(({ friend, leftOut }) => friend && !friend.isWaiting && !leftOut).length;
  return {
    friends,
    contacts: people.filter(({ connects, leftOut }) => connects && !leftOut).length,
    reach: reach(state),
    hasFewFriends: friends < 5,
    clubs: clubs.map(({ id, name }) => ({ circle: id, name })),
    leftOut: people.filter(({ leftOut }) => leftOut).map(({ id, name }) => ({ id, name })),
    hasOneOperator: network.hasOneOperator,
  };
}

const MESSAGES = 500;

export function changeMyOffer(id: Id, change: Partial<StoredMyOffer>) {
  update(({ myOffers: mine }) => ({ myOffers: mine.map((offer) => (offer.id === id ? { ...offer, ...change } : offer)) }));
}

export function continuePublishing(id: Id, sent = 0) {
  if (sent >= MESSAGES) return changeMyOffer(id, { publishing: { state: "sent", at: now() } });
  changeMyOffer(id, { publishing: { state: "sending", sent, total: MESSAGES } });
  later(500, () => continuePublishing(id, sent + 80));
}

export function publishOffer(id: Id) {
  if (!getState().status.offline) return continuePublishing(id);
  changeMyOffer(id, { publishing: { state: "waiting for connection" } });
  update(({ status }) => ({ status: { ...status, queued: status.queued + 1 } }));
}

function setStatus(id: Id, status: StoredMyOffer["status"]) {
  changeMyOffer(id, { status, endsAt: status === "ended" ? now() : now() + OFFER_LIFETIME });
  update(({ chats }) => ({
    chats: chats.map((chat) => {
      if (chat.offer.id !== id) return chat;
      const isUnanswered = status === "ended" && chat.phase.type === "asked me";
      return { ...chat, offer: { ...chat.offer, status }, phase: isUnanswered ? { type: "offer ended" } : chat.phase };
    }),
  }));
  publishOffer(id);
}

export const offers: OffersModel = {
  useMyOffers: () => useDemo(myOffers),
  useMyOffer: (id) => useDemo(myOffer, id),
  useAudience: () => useDemo(audienceFacts),
  pause: (id) => setStatus(id, "paused"),
  resume: (id) => setStatus(id, "active"),
  end: (id) => setStatus(id, "ended"),
  renew: (id) => changeMyOffer(id, { endsAt: now() + OFFER_LIFETIME }),
};

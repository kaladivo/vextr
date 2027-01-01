import { batch, computed } from "@preact/signals-core";
import { isMutual, reviseOffer, type MediaFile, type OwnOffer } from "@vextr/core";
import { byName, sorted } from "@/model/list";
import type { OfferCard, Page } from "@/model/market";
import { hasReceivers, type AudienceFacts, type MyOffer, type MyOfferCard, type MyOffers, type OffersModel, type Publishing } from "@/model/offers";
import type { Parts } from "../parts";
import { inLastDay } from "../posting";
import { useValue, view, viewOf } from "../reactive";
import type { ChatsView } from "./chats";
import { statusOf, type OfferCards } from "./offerCards";

const FEW_FRIENDS = 5;

export function createMyOffers({ state, posting, relays, photos }: Parts, { mine }: OfferCards, chats: ChatsView) {
  const { clubs, clubCircle, people, minute } = state;
  const clubRows = computed(() => sorted(clubs.value.map((club) => ({ circle: clubCircle(club).key.pk, name: club.name })), byName));

  const isMissing = ({ encryptedHash }: MediaFile) => photos.pictureOf(encryptedHash) !== undefined && !photos.hasUploaded(encryptedHash);

  function publishingOf(own: OwnOffer): Publishing {
    if (statusOf(own.offer, minute.value) === "active" && !hasReceivers(own.audience, facts.value)) return { state: "nobody yet" };
    const { sent, total, missing, isWaiting, at } = posting.progressOf(own);
    // Until the first message is planned there is no generation, and a total of zero.
    const isDone = total > 0 && sent === total;
    if (isDone) return own.offer.status === "active" && own.offer.images.some(isMissing) ? { state: "photos missing" } : { state: "sent", at };
    if (relays.isOffline.value) return { state: "waiting for connection" };
    const isSilent = missing.length > 0 && missing.every((relay) => posting.silent.value.has(relay));
    if (isSilent) return { state: "some servers silent", servers: missing.map((relay) => new URL(relay).host), isRetrying: isWaiting };
    return { state: "sending", sent, total };
  }

  function cardOf({ own, card }: { readonly own: OwnOffer; readonly card: OfferCard }): MyOfferCard {
    const { offer, audience } = own;
    const requests = chats.rows.value.filter((row) => row.note === "new request" && row.offer.id === offer.id);
    return {
      ...card,
      audience: { to: audience.to, clubs: clubRows.value.filter(({ circle }) => audience.clubs.includes(circle)) },
      publishing: publishingOf(own),
      newRequests: requests.length,
      endsAt: offer.expiresAt,
    };
  }
  const cards = view(() => mine.value.map(cardOf));

  const list = view((): MyOffers => {
    const having = (status: MyOfferCard["status"]) => cards.value.filter((card) => card.status === status);
    return { active: having("active"), paused: having("paused"), ended: having("ended") };
  });

  const pageOf = viewOf((id: string): Page<"offer", MyOffer> => {
    const card = cards.value.find((item) => item.id === id);
    const own = mine.value.find((item) => item.card.id === id)?.own;
    if (!card || !own) return { state: "gone" };
    const talks = chats.rows.value.filter(({ offer }) => offer.id === id);
    const isNew = ({ note }: (typeof talks)[number]) => note === "new request";
    return {
      state: "ready",
      offer: { ...card, photos: own.offer.images.map(photos.photoOf), chats: [...talks.filter(isNew), ...talks.filter((row) => !isNew(row))] },
    };
  });

  const facts = view((): AudienceFacts => {
    const friends = people.value.filter(({ friend, leftOut }) => friend && isMutual(friend) && !leftOut).length;
    return {
      friends,
      contacts: people.value.filter(({ connects, leftOut }) => connects && !leftOut).length,
      reach: state.reach.value,
      hasFewFriends: friends < FEW_FRIENDS,
      clubs: clubRows.value,
      leftOut: people.value.filter(({ leftOut }) => leftOut).map(({ id, name }) => ({ id, name })),
      hasOneOperator: hasOneOperator([state.config.verifier, ...state.directories.value]),
    };
  });

  const model: OffersModel = {
    useMyOffers: () => useValue(list),
    useMyOffer: (id) => useValue(pageOf(id)),
    useAudience: () => useValue(facts),
    pause: (id) => posting.revise(id, { status: "paused" }),
    resume: (id) => posting.revise(id, { status: "active" }),
    end: (id) => posting.revise(id, { status: "ended" }),
    renew: (id) => posting.revise(id, {}),
  };

  return {
    model,
    clubs: clubRows,
    /** Changes that wait for a connection. */
    queued: computed(() => cards.value.filter(({ publishing }) => publishing.state === "waiting for connection").length),
    /** Active offers that go to a club. */
    inClub: (circle: string) => mine.value.filter(({ own }) => own.audience.clubs.includes(circle) && statusOf(own.offer, minute.value) === "active"),
    /** An offer that nobody else gets is paused. */
    takeOut(circle: string) {
      batch(() => {
        for (const { own } of mine.peek()) {
          const { offer, audience } = own;
          if (!audience.clubs.includes(circle) || offer.status === "ended") continue;
          const clubsLeft = audience.clubs.filter((club) => club !== circle);
          const isForNobody = audience.to === null && clubsLeft.length === 0;
          posting.store(reviseOffer(offer, isForNobody ? { status: "paused" } : {}, inLastDay()), { ...audience, clubs: clubsLeft });
        }
      });
    },
  };
}
export type MyOffersView = ReturnType<typeof createMyOffers>;

/** Judged by the domain that somebody pays for, because nothing else is known about who runs a server. */
export function hasOneOperator(servers: readonly { readonly domain: string }[]): boolean {
  return new Set(servers.map(({ domain }) => domain.split(".").slice(-2).join("."))).size < 2;
}

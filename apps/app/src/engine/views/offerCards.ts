import { batch, computed } from "@preact/signals-core";
import {
  bodiesToFollow,
  closestFirst,
  DAY,
  PAYMENTS,
  readPayments,
  type Hex,
  type Identifier,
  type Offer,
  type OfferVersion,
  type OwnOffer,
  type ReceivedOffer,
} from "@vextr/core";
import { sorted } from "@/model/list";
import type { HiddenBy, OfferCard } from "@/model/market";
import type { Age, Connection, Language, OfferStatus, OfferSummary, Photo } from "@/model/shared";
import { isFromFriend } from "../offersState";
import type { Parts } from "../parts";
import { formatNumber } from "@/model/phoneNumbers";
import { remember } from "../reactive";
import { KNOWN_LANGUAGES } from "../settings";
import { rowId, type StoredRoute } from "../storage/tables";

/** An offer of somebody else with everything that a screen needs. */
export type TheirOffer = {
  readonly card: OfferCard;
  readonly photos: readonly Photo[];
  readonly endsAt: number;
  readonly hiddenBy: HiddenBy | null;
  /** Milliseconds. */
  readonly seenAt: number;
  readonly received: ReceivedOffer;
  readonly version: OfferVersion;
};

export const COOLING_DOWN = 2 * DAY;

export const avatarOf = (pubkey: Hex) => pubkey.slice(0, 14);

export const summaryOf = remember((offer: Offer): Omit<OfferSummary, "status"> => {
  const { type, side, text, areas, remote, languages } = offer;
  const common = { type, side, text, areas, remote, languages: [...new Set(languages.map(languageOf))] };
  const payments = readPayments(offer.payments);
  if (offer.type !== "bitcoin") return { ...common, title: offer.title, price: offer.price, payments };
  const { networks, ...terms } = offer.terms;
  const all = PAYMENTS.filter((payment) => payments.includes(payment) || networks.some((network) => network === payment));
  return { ...common, title: "", price: { type: "bitcoin", ...terms }, payments: all };
});

const languageOf = (code: string): Language => KNOWN_LANGUAGES.find((known) => known === code) ?? "other";

/** An offer that ran out has ended, whatever it says itself. */
export const statusOf = ({ status, expiresAt }: Offer, now: number): OfferStatus => (expiresAt > now ? status : "ended");

export function ageOf(publishedAt: number, now: number): Age {
  const startOfDay = new Date(now * 1000).setHours(0, 0, 0, 0) / 1000;
  if (publishedAt >= startOfDay) return { unit: "today" };
  const daysSinceMonday = (new Date(now * 1000).getDay() + 6) % 7;
  const monday = startOfDay - daysSinceMonday * DAY;
  if (publishedAt >= monday) return { unit: "this week" };
  if (publishedAt >= monday - 7 * DAY) return { unit: "last week" };
  const count = Math.ceil((monday - publishedAt) / (7 * DAY));
  return count < 8 ? { unit: "weeks", count } : { unit: "older" };
}

/** Turns what the engine knows about offers into what the screens show. */
export function createOfferCards({ state, offers, chatsState, photos, reports }: Parts) {
  const { tables, minute, peopleByIdentifier, peopleByPeer, clubs, clubCircle } = state;

  // Connections

  const clubsByCircle = computed(() => new Map(clubs.value.map((club) => [clubCircle(club).key.pk, club])));

  /** Somebody may have been removed since, and then only the number or an old name is left. */
  function personWith(identifier: Identifier) {
    const { id = rowId(identifier), name, number = null } = peopleByIdentifier.value.get(identifier) ?? {};
    const phone = number ?? (identifier.startsWith("tel:") ? identifier.slice("tel:".length) : null);
    return { id, name: name || (phone ? formatNumber(phone) : ""), phone: phone && formatNumber(phone) };
  }
  function friendWith(peer: Hex) {
    const { id = rowId(peer), name, number = null } = peopleByPeer.value.get(peer) ?? {};
    return { id, name: name ?? tables.friend.get(rowId(peer))?.name ?? "", phone: number && formatNumber(number) };
  }

  function connectionOf(route: StoredRoute): Connection {
    switch (route.via) {
      case "own":
        return { via: "friend", circle: "friends" };
      case "own number":
        return { via: "my number", circle: "my number" };
      case "contact": {
        const person = personWith(route.identifier);
        return { via: "contact", circle: person.id, person };
      }
      case "friend":
        return { via: "friend of", circle: route.peer, person: friendWith(route.peer) };
      case "club":
        return { via: "club", circle: route.club, name: clubsByCircle.value.get(route.club)?.name ?? "" };
      case "unproven":
        return { via: "unproven" };
    }
  }

  function connectionsOf(routes: readonly StoredRoute[]): readonly Connection[] {
    const connections = closestFirst(routes).map(connectionOf);
    // My circle and my mailbox are one connection.
    return [...new Map(connections.map((connection) => [JSON.stringify(connection), connection])).values()];
  }

  // Theirs

  const today = computed(() => new Date(minute.value * 1000).setHours(0, 0, 0, 0) / 1000);

  function theirsOf(received: ReceivedOffer): TheirOffer[] {
    const { offerPubkey } = received;
    const stored = offers.storedOf(offerPubkey);
    if (!stored?.version) return [];
    const { offer } = stored.version;
    const isForMe = bodiesToFollow(stored, received).length > 0;
    const mark = tables.mark.get(rowId(offerPubkey));
    const { chatId } = talkAbout(offerPubkey);
    const [first] = offer.images;
    const card: OfferCard = {
      ...summaryOf(offer),
      id: offerPubkey,
      avatar: avatarOf(offerPubkey),
      connections: connectionsOf(received.readers.map(({ route }) => route)),
      status: isForMe ? statusOf(offer, minute.value) : "ended",
      photo: first ? photos.photoOf(first) : null,
      age: ageOf(offer.publishedAt, today.value),
      saved: mark?.saved ?? false,
      chatId,
      mine: false,
    };
    return [
      {
        card,
        photos: offer.images.map(photos.photoOf),
        endsAt: offer.expiresAt,
        hiddenBy: hiddenBy(received),
        seenAt: stored.seenAt,
        received,
        version: stored.version,
      },
    ];
  }

  function hiddenBy(received: ReceivedOffer): HiddenBy | null {
    const { offerPubkey } = received;
    const mark = tables.mark.get(rowId(offerPubkey));
    if (mark?.hidden || chatsState.byOffer.value.get(offerPubkey)?.row.blocked) return mark?.reported ? "my report" : "me";
    const isShownAgain = mark?.hidden === false;
    const stays = isShownAgain || mark?.saved || talkAbout(offerPubkey).chatId !== null || isFromFriend(received);
    return stays ? null : (reports.reported.value.get(offerPubkey) ?? null);
  }

  /** The chat about an offer that is still open, or when I may ask again. */
  function talkAbout(offerPubkey: Hex): { readonly chatId: string | null; readonly askAgainAt: number | null } {
    const chat = chatsState.byOffer.value.get(offerPubkey);
    if (!chat) return { chatId: null, askAgainAt: null };
    const { phase, decided } = chat.state;
    if (!chat.row.blocked && (phase === "requested" || phase === "accepted")) return { chatId: chat.id, askAgainAt: null };
    const askAgainAt = phase === "declined" && decided ? decided.at + COOLING_DOWN : 0;
    return { chatId: null, askAgainAt: askAgainAt > minute.value ? askAgainAt : null };
  }

  const theirs = computed((): ReadonlyMap<Hex, TheirOffer> =>
    new Map([...offers.received.value.values()].flatMap(theirsOf).map((offer) => [offer.version.pubkey, offer])),
  );

  // Mine

  function myCardOf({ offer }: OwnOffer): OfferCard {
    const [first] = offer.images;
    return {
      ...summaryOf(offer),
      id: offer.id,
      avatar: avatarOf(state.keys.offer(offer.id).pk),
      connections: [],
      // Readers do not see it anyway, and I may want it back after months.
      status: offer.status === "paused" ? "paused" : statusOf(offer, minute.value),
      // The end deletes its photos from the servers.
      photo: first && offer.status !== "ended" ? photos.photoOf(first) : null,
      age: ageOf(offer.publishedAt, today.value),
      saved: false,
      chatId: null,
      mine: true,
    };
  }
  const mine = computed(() =>
    sorted(offers.mine.value.values(), (a, b) => b.offer.publishedAt - a.offer.publishedAt).map((own) => ({ own, card: myCardOf(own) })),
  );

  // Hidden circles

  const hiddenCircles = computed(() => [...tables.hiddenCircle.rows().values()].filter(({ hidden }) => hidden).map(({ route }) => connectionOf(route)));
  const hiddenIds = computed(() => new Set(hiddenCircles.value.map(circleOf)));
  /** Hidden only when every way it came is hidden. */
  const isHidden = ({ connections }: OfferCard) => hiddenIds.value.size > 0 && connections.every((connection) => hiddenIds.value.has(circleOf(connection)));

  /** Everything I may see, newest first. */
  const visible = computed((): readonly { readonly card: OfferCard; readonly seenAt: number }[] => {
    const all = [
      ...mine.value.map(({ own, card }) => ({ card, seenAt: 0, publishedAt: own.offer.publishedAt })),
      ...[...theirs.value.values()].flatMap(({ card, seenAt, hiddenBy: by, version }) =>
        by || isHidden(card) ? [] : [{ card, seenAt, publishedAt: version.offer.publishedAt }],
      ),
    ];
    return sorted(all, (a, b) => b.publishedAt - a.publishedAt || (a.card.id < b.card.id ? -1 : 1));
  });

  /** Takes back my mark, my report, and the block of the chat about it. From then on reports of others do not hide it. */
  function showAgain(offerPubkey: Hex) {
    const chat = chatsState.byOffer.peek().get(offerPubkey);
    batch(() => {
      tables.mark.put(rowId(offerPubkey), { offer: offerPubkey, hidden: false, reported: false });
      if (chat) tables.chat.change(chat.id, { blocked: false });
    });
  }

  return { theirs, mine, visible, hiddenCircles, hiddenIds, isHidden, connectionOf, connectionsOf, talkAbout, showAgain };
}
export type OfferCards = ReturnType<typeof createOfferCards>;

export const circleOf = (connection: Connection): string | null => (connection.via === "unproven" ? null : connection.circle);

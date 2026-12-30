import { findTag, tagValue, tagValues, toRumor, type EventTemplate, type Rumor, type Tag } from "./event";
import { isGeohashCell } from "./geohash";
import { KIND } from "./kinds";
import { newId } from "./keys";
import { fileToImeta, readImeta, type MediaFile } from "./media";
import { readCurrency, readDecimal, type Decimal, type Money } from "./money";
import type { RelayUrl } from "./net/url";
import { check, parsed, readHex, readIntText, readOneOf, readText } from "./parse";
import type { Hex } from "./secp";
import { expirationTag, readExpiration, readRelays, relayTags } from "./tags";
import { DAY } from "./time";
import { fitsWrap } from "./wrap";

export const OFFER_LIFETIME = 14 * DAY;
const RENEW_BEFORE = 7 * DAY;

export const OFFER_LIMITS = { title: 100, text: 5000, images: 6, payments: 10, payment: 40, place: 100, languages: 10 };

export type Place = { readonly name: string; readonly cell: string };

export type BitcoinNetwork = "onchain" | "lightning";
export const BITCOIN_NETWORKS: readonly BitcoinNetwork[] = ["onchain", "lightning"];

/** Tags of NIP-69 around a bitcoin offer. */
export type BitcoinTerms = {
  readonly currency: string;
  readonly min: Decimal;
  readonly max: Decimal;
  readonly payments: readonly string[];
  /** Percent above or below the market price. */
  readonly premium: number;
  readonly networks: readonly BitcoinNetwork[];
};

/** Null means "ask me". `per` is for services. */
export type Price = Money & { readonly per: "hour" | "day" | "month" | null };

type OfferBase = {
  readonly id: Hex;
  /** What the author does: sells or buys. */
  readonly side: "sell" | "buy";
  readonly title: string;
  readonly text: string;
  /** Null when the offer has no meeting place. */
  readonly place: Place | null;
  /** Can be done without meeting. It may have a place at the same time. */
  readonly remote: boolean;
  readonly images: readonly MediaFile[];
  readonly languages: readonly string[];
  readonly status: "active" | "ended";
  readonly publishedAt: number;
  readonly expiresAt: number;
  readonly revision: number;
  /** Decides between two of my devices that made the same revision. Readers and my devices see the same winner. */
  readonly editedAt: number;
  /** Where the author reads requests. */
  readonly relays: readonly RelayUrl[];
};

export type BitcoinOffer = OfferBase & { readonly type: "bitcoin"; readonly terms: BitcoinTerms };
export type ListingOffer = OfferBase & { readonly type: "item" | "service"; readonly price: Price | null };
export type Offer = BitcoinOffer | ListingOffer;

/** One received version of an offer. */
export type OfferVersion = {
  readonly offer: Offer;
  readonly pubkey: Hex;
  readonly rumorId: Hex;
};

type Assigned = "id" | "status" | "publishedAt" | "expiresAt" | "revision" | "editedAt";
type DraftOf<T> = T extends Offer ? Omit<T, Assigned> : never;
/** What the user fills in. */
export type OfferDraft = DraftOf<Offer>;

export function newOffer(draft: OfferDraft, now: number): Offer {
  const times = { publishedAt: now, editedAt: now, expiresAt: now + OFFER_LIFETIME };
  return { ...draft, ...times, id: newId(), status: "active", revision: 1 };
}

/** The next version after an edit, a renewal, a pause or an end. The expiry never moves back, so no old version outlives it. */
export function reviseOffer<T extends Offer>(offer: T, changes: Partial<T>, now: number): T {
  const ends = changes.status === "ended";
  return {
    ...offer,
    ...changes,
    id: offer.id,
    revision: offer.revision + 1,
    editedAt: Math.max(now, offer.editedAt + 1),
    expiresAt: ends ? offer.expiresAt : Math.max(offer.expiresAt, now + OFFER_LIFETIME),
  };
}

/** False when a text is too long or a value is out of range. Readers would drop such an offer. */
export function isValidOffer(offer: Offer): boolean {
  const rumor = toRumor(offerTemplate(offer), "0".repeat(64));
  return fitsWrap(rumor) && parseOffer(rumor) !== null;
}

export function isRenewalDue(offer: Offer, now: number): boolean {
  return offer.status === "active" && offer.expiresAt - now < RENEW_BEFORE;
}

/** NIP-99, with the tag names of NIP-69 for bitcoin. */
export function offerTemplate(offer: Offer): EventTemplate {
  const tags: Tag[] = [
    ["d", offer.id],
    ["t", offer.type],
    ["k", offer.side],
    ["title", offer.title],
    ["published_at", String(offer.publishedAt)],
    ["status", offer.status === "active" ? "active" : "sold"],
    ["revision", String(offer.revision)],
    expirationTag(offer.expiresAt),
    ...(offer.place
      ? [
          ["location", offer.place.name],
          ["g", offer.place.cell],
        ]
      : []),
    ...(offer.remote ? [["remote", "true"]] : []),
    ...offer.languages.map((language) => ["language", language]),
    ...(offer.type === "bitcoin" ? termsTags(offer.terms) : priceTags(offer.price)),
    ...offer.images.map(fileToImeta),
    ...relayTags(offer.relays),
  ];
  return { kind: KIND.offer, created_at: offer.editedAt, tags, content: offer.text };
}

function termsTags(terms: BitcoinTerms): Tag[] {
  return [
    ["f", terms.currency],
    ["fa", terms.min, terms.max],
    ["premium", String(terms.premium)],
    ...terms.payments.map((payment) => ["pm", payment]),
    ...terms.networks.map((network) => ["layer", network]),
  ];
}

function priceTags(price: Price | null): Tag[] {
  if (!price) return [];
  return [["price", price.amount, price.currency, ...(price.per ? [price.per] : [])]];
}

export function parseOffer(rumor: Rumor): OfferVersion | null {
  if (rumor.kind !== KIND.offer) return null;
  return parsed(() => ({
    offer: readOffer(rumor),
    pubkey: rumor.pubkey,
    rumorId: rumor.id,
  }));
}

function readOffer(rumor: Rumor): Offer {
  const tag = (name: string) => tagValue(rumor, name);
  const languages = tagValues(rumor, "language");
  const images = rumor.tags.filter(([name]) => name === "imeta");
  check(languages.length <= OFFER_LIMITS.languages && images.length <= OFFER_LIMITS.images, "too many tags");
  const base: OfferBase = {
    id: readHex(tag("d"), "d", 16),
    side: readOneOf(tag("k"), "side", ["sell", "buy"]),
    title: readText(tag("title"), "title", OFFER_LIMITS.title),
    text: readText(rumor.content, "text", OFFER_LIMITS.text),
    place: readPlace(rumor),
    remote: tag("remote") === "true",
    images: images.map(readImeta),
    languages: languages.map((language) => readText(language, "language", 10)),
    status: readOneOf(tag("status"), "status", ["active", "sold"]) === "active" ? "active" : "ended",
    publishedAt: readIntText(tag("published_at"), "published_at"),
    expiresAt: readExpiration(rumor) ?? 0,
    revision: readIntText(tag("revision"), "revision", 1),
    editedAt: rumor.created_at,
    relays: readRelays(rumor),
  };
  check(base.expiresAt > 0, "expiration");
  const type = readOneOf(tag("t"), "type", ["bitcoin", "item", "service"]);
  return type === "bitcoin" ? { ...base, type, terms: readTerms(rumor) } : { ...base, type, price: readPrice(rumor) };
}

function readPlace(rumor: Rumor): Place | null {
  const name = tagValue(rumor, "location");
  if (name === undefined) return null;
  const cell = tagValue(rumor, "g") ?? "";
  check(isGeohashCell(cell), "place");
  return { name: readText(name, "place", OFFER_LIMITS.place), cell };
}

function readTerms(rumor: Rumor): BitcoinTerms {
  const [, min, max = min] = findTag(rumor, "fa") ?? [];
  const payments = tagValues(rumor, "pm");
  check(payments.length <= OFFER_LIMITS.payments, "payments");
  const premium = tagValue(rumor, "premium") ?? "0";
  check(/^-?\d{1,3}(\.\d{1,2})?$/.test(premium), "premium");
  const terms = {
    currency: readCurrency(tagValue(rumor, "f")),
    min: readDecimal(min, "amount"),
    max: readDecimal(max, "amount"),
    payments: payments.map((payment) => readText(payment, "payment", OFFER_LIMITS.payment)),
    premium: Number(premium),
    networks: tagValues(rumor, "layer").map((network) => readOneOf(network, "network", BITCOIN_NETWORKS)),
  };
  check(Number(terms.min) <= Number(terms.max), "amount");
  return terms;
}

function readPrice(rumor: Rumor): Price | null {
  const [name, amount, currency, per] = findTag(rumor, "price") ?? [];
  if (name === undefined) return null;
  return {
    amount: readDecimal(amount, "price"),
    currency: readCurrency(currency),
    per: per === undefined ? null : readOneOf(per, "per", ["hour", "day", "month"]),
  };
}

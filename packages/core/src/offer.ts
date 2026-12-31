import { findTag, tagValue, tagValues, toRumor, type EventTemplate, type Rumor, type Tag } from "./event";
import { isGeohashCell } from "./geohash";
import { KIND } from "./kinds";
import { newId } from "./keys";
import { fileToImeta, readImeta, type MediaFile } from "./media";
import { readCurrency, readDecimal, type Decimal } from "./money";
import type { RelayUrl } from "./net/url";
import { check, parsed, readHex, readIntText, readOneOf, readText } from "./parse";
import type { Hex } from "./secp";
import { expirationTag, listTag, readExpiration, readRelays, relayTags } from "./tags";
import { DAY, HOUR } from "./time";
import { fitsWrap } from "./wrap";

/** Renewed only while the author has the app open, so an offer ends 14 to 28 days after that. */
export const OFFER_LIFETIME = 28 * DAY;
const RENEW_BEFORE = 14 * DAY;

export const OFFER_LIMITS = { title: 100, text: 5000, images: 5, areas: 3, distance: 500, place: 100, languages: 10 };

/** Where the author can meet: up to `distance` km around a cell of about 5 km. */
export type Area = { readonly name: string; readonly cell: string; readonly distance: number };

/** `other` also stands for whatever another client wrote and this one does not know. */
export const PAYMENTS = ["cash", "lightning", "onchain", "other"] as const;
export type Payment = (typeof PAYMENTS)[number];

export type BitcoinNetwork = "onchain" | "lightning";
export const BITCOIN_NETWORKS: readonly BitcoinNetwork[] = ["onchain", "lightning"];

/** Tags of NIP-69 around a bitcoin offer. */
export type BitcoinTerms = {
  readonly currency: string;
  readonly min: Decimal;
  readonly max: Decimal;
  /** Percent above or below the market price. */
  readonly premium: number;
  readonly networks: readonly BitcoinNetwork[];
};

/** `per` is for services. */
type PriceUnit = { readonly currency: string; readonly per: "hour" | "day" | "month" | null };
export type Price =
  | ({ readonly type: "amount"; readonly amount: Decimal } & PriceUnit)
  | ({ readonly type: "range"; readonly min: Decimal; readonly max: Decimal } & PriceUnit)
  | { readonly type: "free" }
  /** "Make me an offer". */
  | { readonly type: "ask" };

type OfferBase = {
  readonly id: Hex;
  /** What the author does: sells or buys. */
  readonly side: "sell" | "buy";
  readonly title: string;
  readonly text: string;
  /** Empty when the author does not meet in person. */
  readonly areas: readonly Area[];
  /** Can be done without meeting, only for items and services. It may have areas at the same time. */
  readonly remote: boolean;
  /** How money is paid, for bitcoin offers in cash. There `terms.networks` says how the bitcoin is sent. */
  readonly payments: readonly Payment[];
  readonly images: readonly MediaFile[];
  readonly languages: readonly string[];
  /** Readers hide a paused offer until a later revision is active again. */
  readonly status: "active" | "paused" | "ended";
  readonly publishedAt: number;
  readonly expiresAt: number;
  readonly revision: number;
  /** Decides between two of my devices that made the same revision. Readers and my devices see the same winner. */
  readonly editedAt: number;
  /** Where the author reads requests. */
  readonly relays: readonly RelayUrl[];
};

export type BitcoinOffer = OfferBase & { readonly type: "bitcoin"; readonly terms: BitcoinTerms };
export type ListingOffer = OfferBase & { readonly type: "item" | "service"; readonly price: Price };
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

/**
 * The next version after an edit, a renewal, a pause or an end. The expiry never moves back, so no old version outlives
 * it. Only an active offer is prolonged.
 */
export function reviseOffer<T extends Offer>(offer: T, changes: Partial<T>, now: number): T {
  const isActive = (changes.status ?? offer.status) === "active";
  return {
    ...offer,
    ...changes,
    id: offer.id,
    revision: offer.revision + 1,
    editedAt: Math.max(now, offer.editedAt + 1),
    expiresAt: isActive ? Math.max(offer.expiresAt, now + OFFER_LIFETIME) : offer.expiresAt,
  };
}

/** Written while the clock ran ahead. Readers refuse a version that ends so late. */
export const isAhead = ({ status, expiresAt }: Offer, now: number): boolean => status !== "ended" && expiresAt > now + OFFER_LIFETIME + HOUR;

/** The next version of an offer that `isAhead`, with the right time. No reader has the old one, so the expiry may move back. */
export const redateOffer = <T extends Offer>(offer: T, now: number): T => ({
  ...offer,
  revision: offer.revision + 1,
  publishedAt: Math.min(offer.publishedAt, now),
  editedAt: now,
  expiresAt: now + OFFER_LIFETIME,
});

/** False when a text is too long or a value is out of range. Readers would drop such an offer. */
export function isValidOffer(offer: Offer): boolean {
  const rumor = toRumor(offerTemplate(offer), "0".repeat(64));
  return fitsWrap(rumor) && parseOffer(rumor) !== null;
}

/** Sorts the winner first: an end is final, then the highest revision counts, then the last edit. */
export function compareOffers(a: Offer, b: Offer): number {
  const isEnded = ({ status }: Offer) => Number(status === "ended");
  return isEnded(b) - isEnded(a) || b.revision - a.revision || b.editedAt - a.editedAt;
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
    ...listTag("summary", summaryOf(offer.text)),
    ["published_at", String(offer.publishedAt)],
    ["status", offer.status === "ended" ? "sold" : offer.status],
    ["revision", String(offer.revision)],
    expirationTag(offer.expiresAt),
    ...offer.areas.flatMap(({ name, cell, distance }) => [
      ["location", name, String(distance)],
      ["g", cell],
    ]),
    ...listTag("pm", offer.payments),
    ...(offer.remote ? [["remote", "true"]] : []),
    ...offer.languages.map((language) => ["language", language]),
    ...(offer.type === "bitcoin" ? termsTags(offer.terms) : priceTags(offer.price)),
    ...offer.images.map(fileToImeta),
    ...relayTags(offer.relays),
  ];
  return { kind: KIND.offer, created_at: offer.editedAt, tags, content: offer.text };
}

/** The first line, for other NIP-99 clients. */
function summaryOf(text: string): string[] {
  const [line = ""] = text.split("\n");
  return line === "" ? [] : [[...line].slice(0, OFFER_LIMITS.title).join("")];
}

function termsTags(terms: BitcoinTerms): Tag[] {
  return [
    ["f", terms.currency],
    ["fa", terms.min, terms.max],
    ["premium", String(terms.premium)],
    ...listTag("layer", terms.networks),
  ];
}

/** Other NIP-99 clients show a range as its lower end and "ask" as no price. They need a currency, also for nothing. */
function priceTags(price: Price): Tag[] {
  if (price.type === "ask") return [];
  if (price.type === "free") return [["price", "0", "EUR"]];
  const unit = [price.currency, ...(price.per ? [price.per] : [])];
  if (price.type === "amount") return [["price", price.amount, ...unit]];
  return [
    ["price", price.min, ...unit],
    ["price_max", price.max],
  ];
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
    areas: readAreas(rumor),
    remote: tag("remote") === "true",
    payments: readPayments(findTag(rumor, "pm")?.slice(1) ?? []),
    images: images.map(readImeta),
    languages: languages.map((language) => readText(language, "language", 10)),
    status: readStatus(tag("status")),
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

function readStatus(value: string | undefined): Offer["status"] {
  const status = readOneOf(value, "status", ["active", "paused", "sold"]);
  return status === "sold" ? "ended" : status;
}

/** The first `location` belongs to the first `g`, and so on. */
function readAreas(rumor: Rumor): Area[] {
  const locations = rumor.tags.filter(([name]) => name === "location");
  const cells = tagValues(rumor, "g");
  check(locations.length <= OFFER_LIMITS.areas && cells.length === locations.length, "areas");
  return locations.map(([, name, distance], i) => {
    const cell = cells[i] ?? "";
    check(isGeohashCell(cell), "area");
    return {
      name: readText(name, "area", OFFER_LIMITS.place),
      cell,
      distance: readIntText(distance, "distance", 1, OFFER_LIMITS.distance),
    };
  });
}

/** Also for what an older version of the app stored. */
export function readPayments(values: readonly string[]): Payment[] {
  return [...new Set(values.map((value) => PAYMENTS.find((payment) => payment === value) ?? "other"))];
}

function readTerms(rumor: Rumor): BitcoinTerms {
  const [, min, max = min] = findTag(rumor, "fa") ?? [];
  const premium = tagValue(rumor, "premium") ?? "0";
  check(/^-?\d{1,3}(\.\d{1,2})?$/.test(premium), "premium");
  return {
    currency: readCurrency(tagValue(rumor, "f")),
    ...readRange(min, max),
    premium: Number(premium),
    networks: (findTag(rumor, "layer") ?? []).slice(1).map((network) => readOneOf(network, "network", BITCOIN_NETWORKS)),
  };
}

function readRange(min: string | undefined, max: string | undefined): { min: Decimal; max: Decimal } {
  const range = { min: readDecimal(min, "amount"), max: readDecimal(max, "amount") };
  check(Number(range.min) <= Number(range.max), "amount");
  return range;
}

function readPrice(rumor: Rumor): Price {
  const [name, amount, currency, per] = findTag(rumor, "price") ?? [];
  const max = findTag(rumor, "price_max");
  if (name === undefined) return { type: "ask" };
  if (!max && Number(readDecimal(amount, "price")) === 0) return { type: "free" };
  const unit: PriceUnit = {
    currency: readCurrency(currency),
    per: per === undefined ? null : readOneOf(per, "per", ["hour", "day", "month"]),
  };
  if (max) return { type: "range", ...readRange(amount, max[1]), ...unit };
  return { type: "amount", amount: readDecimal(amount, "price"), ...unit };
}

import { geohashCenter, PAYMENTS } from "@vextr/core";
import { reversed, sorted } from "./list";
import type { OfferCard } from "./market";
import { namesOf, type Place } from "./places";
import { matches } from "./search";
import type { Area, Connection, Currency, Id, Language, OfferPrice, OfferType, Payment, Side } from "./shared";

/** Said from the reader's side: "Buy bitcoin" shows people who sell it. */
export const CHIPS = {
  "buy bitcoin": { type: "bitcoin", side: "sell" },
  "sell bitcoin": { type: "bitcoin", side: "buy" },
  "buy things": { type: "item", side: "sell" },
  "sell things": { type: "item", side: "buy" },
  "need a service": { type: "service", side: "sell" },
  "offer a service": { type: "service", side: "buy" },
} as const satisfies Record<string, { type: OfferType; side: Side }>;
export type Chip = keyof typeof CHIPS;

export const SORTS = [
  "newest",
  "oldest",
  "lowest price",
  "highest price",
  /** Offer it only when bitcoin offers can be on the list. */
  "lowest premium",
  "closest connection",
] as const;
export type Sort = (typeof SORTS)[number];

/** `other` says too little to look for it. */
export const FILTER_PAYMENTS = PAYMENTS.filter((payment) => payment !== "other");

/** Empty lists mean "any". */
export type Filters = {
  readonly chips: readonly Chip[];
  readonly search: string;
  readonly savedOnly: boolean;
  readonly connection: "all" | "friends" | "friends of friends" | "clubs";
  /** The `circle` of a club. */
  readonly club: Id | null;
  readonly near: { readonly place: Place; readonly distance: number } | null;
  readonly price: {
    /** Somebody may type them the other way round, so read them with `priceLimits`. */
    readonly min: number | null;
    readonly max: number | null;
    readonly currency: Currency;
    readonly freeOnly: boolean;
  };
  readonly payments: readonly Payment[];
  readonly how: readonly ("in person" | "remote")[];
  readonly languages: readonly Language[];
  readonly sort: Sort;
};

export function noFilters(currency: Currency): Filters {
  return {
    chips: [],
    search: "",
    savedOnly: false,
    connection: "all",
    club: null,
    near: null,
    price: { min: null, max: null, currency, freeOnly: false },
    payments: [],
    how: [],
    languages: [],
    sort: "newest",
  };
}

/** Saved filters may name a payment that is gone, and nothing on the page could take it off. */
export const knownFilters = (saved: Filters): Filters => ({
  ...saved,
  payments: FILTER_PAYMENTS.filter((payment) => saved.payments.includes(payment)),
});

/** One filter that is on. Pass `without` to `setFilters` to take it off. */
export type ActiveFilter = { readonly without: Filters } & (
  | { readonly type: "chip"; readonly chip: Chip }
  | { readonly type: "search"; readonly search: string }
  | { readonly type: "saved" }
  | { readonly type: "connection"; readonly connection: Filters["connection"] }
  | { readonly type: "club"; readonly club: Id }
  | { readonly type: "near"; readonly place: Place; readonly distance: number }
  | { readonly type: "price"; readonly price: Filters["price"] }
  | { readonly type: "payment"; readonly payment: Payment }
  | { readonly type: "how"; readonly how: "in person" | "remote" }
  | { readonly type: "language"; readonly language: Language }
);

export function activeFilters(filters: Filters): readonly ActiveFilter[] {
  const { chips, search, savedOnly, connection, club, near, price, payments, how, languages } = filters;
  const without = (changes: Partial<Filters>): Filters => ({ ...filters, ...changes });
  const except = <T>(list: readonly T[], item: T) => list.filter((other) => other !== item);
  const hasPrice = price.freeOnly || price.min !== null || price.max !== null;
  const anyPrice = { ...price, min: null, max: null, freeOnly: false };
  return [
    ...chips.map((chip) => ({ type: "chip", chip, without: without({ chips: except(chips, chip) }) }) as const),
    ...(search.trim() ? [{ type: "search", search, without: without({ search: "" }) } as const] : []),
    ...(savedOnly ? [{ type: "saved", without: without({ savedOnly: false }) } as const] : []),
    ...(connection === "all" ? [] : [{ type: "connection", connection, without: without({ connection: "all" }) } as const]),
    ...(club === null ? [] : [{ type: "club", club, without: without({ club: null }) } as const]),
    ...(near ? [{ type: "near", ...near, without: without({ near: null }) } as const] : []),
    ...(hasPrice ? [{ type: "price", price, without: without({ price: anyPrice }) } as const] : []),
    ...payments.map(
      (payment) => ({ type: "payment", payment, without: without({ payments: except(payments, payment) }) }) as const,
    ),
    ...how.map((item) => ({ type: "how", how: item, without: without({ how: except(how, item) }) }) as const),
    ...languages.map(
      (language) => ({ type: "language", language, without: without({ languages: except(languages, language) }) }) as const,
    ),
  ];
}

/** The price of one bitcoin in a currency, which also converts between two currencies. Null when unknown. */
export type RateOf = (currency: string) => number | null;

/** `newestFirst` is the whole list, the result is what to show. Paused and ended offers show only among the saved ones. */
export function applyFilters(newestFirst: readonly OfferCard[], filters: Filters, rateOf: RateOf): readonly OfferCard[] {
  const found = newestFirst.filter((offer) => fits(offer, filters, rateOf));
  return sortOffers(found, filters, rateOf);
}

function fits(offer: OfferCard, filters: Filters, rateOf: RateOf): boolean {
  const { chips, search, savedOnly, connection, club, near, price, payments, how, languages } = filters;
  const { connections, areas } = offer;
  return (
    (offer.status === "active" || (savedOnly && offer.saved)) &&
    (chips.length === 0 || chips.some((chip) => CHIPS[chip].type === offer.type && CHIPS[chip].side === offer.side)) &&
    (!savedOnly || offer.saved) &&
    (connection === "all" || connections.some(({ via }) => KIND_OF[via] === connection)) &&
    (club === null || connections.some((item) => item.via === "club" && item.circle === club)) &&
    (near === null || areas.some((area) => distanceBetween(area, near.place) <= near.distance + area.distance)) &&
    fitsPrice(offer.price, price, rateOf) &&
    (payments.length === 0 || payments.some((payment) => offer.payments.includes(payment))) &&
    (how.length === 0 || (how.includes("remote") && offer.remote) || (how.includes("in person") && areas.length > 0)) &&
    (languages.length === 0 || languages.some((language) => offer.languages.includes(language))) &&
    matches(search, [offer.title, offer.text, ...areas.flatMap(({ name }) => namesOf(name)), ...connections.flatMap(nameIn)])
  );
}

/** Only what the card shows. */
const nameIn = (connection: Connection): readonly string[] =>
  connection.via === "club" ? [connection.name] : "person" in connection ? [connection.person.name] : [];

const KIND_OF: Record<Connection["via"], Filters["connection"]> = {
  friend: "friends",
  "my number": "friends of friends",
  contact: "friends of friends",
  "friend of": "friends of friends",
  club: "clubs",
  unproven: "all",
};

/** The lower one is where it starts, whichever field it is in. */
export const priceLimits = ({ min, max }: Pick<Filters["price"], "min" | "max">) =>
  min !== null && max !== null && min > max ? { min: max, max: min } : { min, max };

function fitsPrice(price: OfferPrice, wanted: Filters["price"], rateOf: RateOf): boolean {
  const { currency, freeOnly } = wanted;
  const { min, max } = priceLimits(wanted);
  if (freeOnly) return price.type === "free";
  if (min === null && max === null) return true;
  const range = priceRange(price, currency, rateOf);
  return range !== null && range.max >= (min ?? 0) && range.min <= (max ?? Number.POSITIVE_INFINITY);
}

/** Null for "make me an offer" and for a currency nobody knows the rate of. */
function priceRange(price: OfferPrice, currency: string, rateOf: RateOf): { min: number; max: number } | null {
  if (price.type === "ask") return null;
  if (price.type === "free") return { min: 0, max: 0 };
  const factor = conversion(price.currency, currency, rateOf);
  if (factor === null) return null;
  const { min, max } = price.type === "amount" ? { min: price.amount, max: price.amount } : price;
  return { min: Number(min) * factor, max: Number(max) * factor };
}

function conversion(from: string, to: string, rateOf: RateOf): number | null {
  if (from === to) return 1;
  const [fromRate, toRate] = [rateOf(from), rateOf(to)];
  return fromRate && toRate ? toRate / fromRate : null;
}

const CLOSEST_FIRST: readonly Connection["via"][] = ["friend", "my number", "friend of", "contact", "club", "unproven"];

function sortOffers(newestFirst: readonly OfferCard[], { sort, price }: Filters, rateOf: RateOf): readonly OfferCard[] {
  /** "Up to 400" counts as 400, or it would look free. */
  const lowestPrice = (offer: OfferCard) => {
    const range = priceRange(offer.price, price.currency, rateOf);
    return range && (range.min || range.max);
  };
  switch (sort) {
    case "newest":
      return newestFirst;
    case "oldest":
      return reversed(newestFirst);
    case "lowest price":
      return sortedBy(newestFirst, lowestPrice);
    case "highest price":
      return sortedBy(newestFirst, (offer) => {
        const lowest = lowestPrice(offer);
        return lowest === null ? null : -lowest;
      });
    case "lowest premium":
      return sortedBy(newestFirst, (offer) => (offer.price.type === "bitcoin" ? offer.price.premium : null));
    case "closest connection":
      return sortedBy(newestFirst, ({ connections }) => (connections[0] ? CLOSEST_FIRST.indexOf(connections[0].via) : null));
  }
}

/** Low values first, null last, equal ones in their old order. */
function sortedBy(offers: readonly OfferCard[], valueOf: (offer: OfferCard) => number | null): readonly OfferCard[] {
  const values = new Map(offers.map((offer) => [offer, valueOf(offer) ?? Number.POSITIVE_INFINITY]));
  const value = (offer: OfferCard) => values.get(offer) ?? 0;
  // Two infinite values would give NaN.
  return sorted(offers, (a, b) => (value(a) === value(b) ? 0 : value(a) - value(b)));
}

const EARTH_RADIUS_KM = 6371;

function distanceBetween(a: Pick<Area, "cell">, b: Pick<Area, "cell">): number {
  const [from, to] = [geohashCenter(a.cell), geohashCenter(b.cell)];
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const height = Math.sin(radians(to.latitude - from.latitude) / 2);
  const width = Math.sin(radians(to.longitude - from.longitude) / 2);
  const chord = height ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * width ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(chord));
}

import type { ReportReason } from "@vextr/core";
import type { Outcome, Reason } from "./outcome";
import type { ActiveFilter, Filters } from "./filters";
import type { Age, AvatarSeed, Connection, Id, NamedPerson, OfferSummary, Photo, Seconds } from "./shared";

export type OfferCard = OfferSummary & {
  readonly id: Id;
  readonly avatar: AvatarSeed;
  /** Closest first. Show the first one and "+2 more". Empty for my own offers. */
  readonly connections: readonly Connection[];
  readonly photo: Photo | null;
  readonly age: Age;
  readonly saved: boolean;
  /** Set when I already talk about it. */
  readonly chatId: Id | null;
  readonly mine: boolean;
};

export type MarketRow =
  | { readonly type: "offer"; readonly id: Id; readonly offer: OfferCard }
  /** A number that too many people saved, such as a taxi: "41 more through Taxi AAA". */
  | {
      readonly type: "crowd";
      readonly id: Id;
      readonly person: NamedPerson;
      readonly count: number;
      /** More came today than the app loads. */
      readonly isCapped: boolean;
      readonly avatars: readonly AvatarSeed[];
    };

/** Each has one main action. */
export type MarketEmpty =
  | "no people"
  /** The friends I added have not opened Vextr since. */
  | "waiting for friends"
  | "no offers"
  | "all filtered"
  | "offline"
  | "loading";

export type Market = {
  /** Sorted, filtered and collapsed. A row keeps its object for as long as nothing in it changes. */
  readonly rows: readonly MarketRow[];
  /** Offers that match, also the collapsed ones. */
  readonly count: number;
  /** Set when `rows` is empty. */
  readonly empty: MarketEmpty | null;
  /** Offers that arrived since the list was shown. `showNew` puts them in. */
  readonly newOffers: number;
  /** What the relays have of a circle is still coming. It goes into the list by itself, unless it is held. */
  readonly loading: boolean;
  readonly refreshing: boolean;
  readonly active: readonly ActiveFilter[];
};

export type Crowd = {
  readonly person: NamedPerson;
  readonly offers: readonly OfferCard[];
  readonly isCapped: boolean;
  /** I left this contact out of my own posts. */
  readonly leftOut: boolean;
};

export type OfferDetail = OfferCard & {
  readonly photos: readonly Photo[];
  readonly endsAt: Seconds;
  readonly footer: OfferFooter;
};

export type OfferFooter =
  | { readonly state: "can request" }
  | { readonly state: "talking"; readonly chatId: Id }
  | { readonly state: "hidden"; readonly by: HiddenBy }
  /** They declined. */
  | { readonly state: "cooling down"; readonly until: Seconds }
  | { readonly state: "ended" }
  /** The author may bring it back. */
  | { readonly state: "paused" }
  | { readonly state: "mine" };

/** `gone`: it never existed here, or it ended long ago. */
export type Page<Name extends string, Value> =
  { readonly state: "loading" | "gone" } | ({ readonly state: "ready" } & { readonly [name in Name]: Value });

export type SetupCard =
  | { readonly type: "bring people" | "recovery key" | "notifications" | "first offer" }
  /** At the limit it goes on by itself. */
  | {
      readonly type: "lookup";
      readonly state: "running" | "waiting" | "limit reached";
      readonly done: number;
      readonly total: number;
      readonly moreAt: Seconds | null;
    };

export type HiddenCircle = { readonly connection: Connection; readonly offers: number };
export { REPORT_REASONS, type ReportReason } from "@vextr/core";
/** By me, also when I blocked the chat about it, or by the reports of so many others. */
export type HiddenBy = "me" | "my report" | { readonly count: number; readonly reason: ReportReason };
export type HiddenOffer = { readonly offer: OfferCard; readonly by: HiddenBy };
/**
 * Who gets my report of an offer. `nobody`: a friend wrote it and could guess that it was me. `no number`: the others, if
 * I confirm my number within a week. `number used`: it reports from another account of mine this month.
 */
export type ReportReach = "others" | "nobody" | "no number" | "number used";

export type MarketModel = {
  useMarket(): Market;
  useFilters(): Filters;
  setFilters(filters: Filters): void;
  /** How many offers filters would show, while the user still changes them. */
  useMatches(filters: Filters): number;
  refresh(): Promise<void>;
  showNew(): void;
  /** While somebody reads further down, nothing may push the list away. */
  hold(isHeld: boolean): void;

  useCrowd(personId: Id): Crowd | null;
  useOffer(id: Id): Page<"offer", OfferDetail>;
  save(id: Id, saved: boolean): void;
  /** False also takes back a report and unblocks the chat about it, which stays closed. */
  hide(id: Id, hidden: boolean): void;
  /** Hides it and blocks the chat about it, also one that ended. */
  block(id: Id): void;
  /** Like `block`. The other readers are told without my name, but not in the first ten minutes, so `hide` can take it back. */
  report(id: Id, reason: ReportReason): void;
  useReportReach(id: Id): ReportReach;
  /** Without those that ended. */
  useHiddenOffers(): readonly HiddenOffer[];
  useHiddenCircles(): readonly HiddenCircle[];
  /** An offer that also came another way stays. */
  hideCircle(circle: Id, hidden: boolean): void;

  /** The request is sent in the background, also after being offline. The value is the new chat. */
  request(
    offerId: Id,
    text: string,
  ): Outcome<Reason<"empty" | "too long" | "offer ended" | "hidden" | "cooling down" | "already talking">, Id>;

  /** One at a time. */
  useSetup(): SetupCard | null;
  dismissSetup(): void;
};

/** Offers that came only through crowded circles become one row per circle, where the newest of them was. */
export function toRows(
  offers: readonly OfferCard[],
  crowded: ReadonlySet<Id>,
  capped: ReadonlySet<Id> = new Set(),
): readonly MarketRow[] {
  const rows = new Map<Id, MarketRow>();
  for (const offer of offers) {
    const crowd = crowdOf(offer, crowded);
    if (!crowd) {
      rows.set(offer.id, rowOf(offer));
      continue;
    }
    const known = rows.get(crowd.circle);
    const { count, avatars } = known?.type === "crowd" ? known : { count: 0, avatars: [] };
    rows.set(crowd.circle, {
      type: "crowd",
      id: crowd.circle,
      person: crowd.person,
      count: count + 1,
      isCapped: capped.has(crowd.circle),
      avatars: avatars.length < 3 ? [...avatars, offer.avatar] : avatars,
    });
  }
  return [...rows.values()];
}

/** A crowd is as wide as all columns, so it waits until the line above it is full. */
export function fillLines(rows: readonly MarketRow[], columns: number): readonly MarketRow[] {
  const filled: MarketRow[] = [];
  let waiting: MarketRow[] = [];
  let inLine = 0;
  for (const row of rows) {
    if (row.type === "crowd") waiting.push(row);
    else {
      filled.push(row);
      inLine = (inLine + 1) % columns;
    }
    if (inLine > 0) continue;
    filled.push(...waiting);
    waiting = [];
  }
  return [...filled, ...waiting];
}

export function crowdOf({ connections }: OfferCard, crowded: ReadonlySet<Id>) {
  const isCrowded = (item: Connection) => item.via === "contact" && crowded.has(item.circle);
  if (connections.length === 0 || !connections.every(isCrowded)) return null;
  return connections.find((item) => item.via === "contact") ?? null;
}

const rowsByOffer = new WeakMap<OfferCard, MarketRow>();

/** The same offer gives the same row, so a list draws only what changed. */
function rowOf(offer: OfferCard): MarketRow {
  const row = rowsByOffer.get(offer) ?? { type: "offer", id: offer.id, offer };
  rowsByOffer.set(offer, row);
  return row;
}

import { type BitcoinNetwork, OFFER_LIMITS, PAYMENTS, readPayments } from "@vextr/core";
import { forbiddenWord } from "./forbidden";
import type { OfferCard, OfferDetail } from "./market";
import type { AudienceFacts } from "./offers";
import type { Outcome } from "./outcome";
import type {
  Area,
  Connection,
  Currency,
  Decimal,
  Id,
  Language,
  OfferPrice,
  OfferType,
  Payment,
  Photo,
  PhotoProblem,
  PickedPhoto,
  Price,
  Side,
} from "./shared";

export const MAX_PHOTOS = OFFER_LIMITS.images;
export const MAX_AREAS = OFFER_LIMITS.areas;
export const MAX_TITLE = OFFER_LIMITS.title;
export const MAX_DESCRIPTION = OFFER_LIMITS.text;
export { PAYMENTS };

/** Everything is what the user typed or chose, so half an answer is fine. Read it through `possibleDraft`. */
export type OfferDraft = {
  readonly type: OfferType | null;
  readonly side: Side | null;
  readonly price: PriceDraft;
  readonly title: string;
  readonly text: string;
  readonly photos: readonly DraftPhoto[];
  readonly inPerson: boolean;
  readonly remote: boolean;
  readonly areas: readonly Area[];
  readonly payments: readonly Payment[];
  readonly languages: readonly Language[];
  readonly audience: AudienceChoice;
};

/** `mode` says which fields count. Bitcoin has only an amount or a range, and the `premium`. */
export type PriceDraft = {
  readonly mode: Price["type"];
  readonly amount: string;
  readonly min: string;
  readonly max: string;
  readonly currency: Currency;
  readonly per: "hour" | "day" | "month" | null;
  readonly premium: number;
};

export type DraftPhoto = { readonly id: Id; readonly uri: string; readonly state: "uploading" | "ready" | "failed" };

export type AudienceChoice = {
  readonly to: "friends" | "friends of friends" | null;
  /** The `circle` of each club. */
  readonly clubs: readonly Id[];
};

export const DRAFT_STEPS = ["type", "side", "price", "words", "where", "audience"] as const;
export type DraftStep = (typeof DRAFT_STEPS)[number];

export type DraftProblem =
  | { readonly step: "type"; readonly reason: "nothing chosen" }
  | { readonly step: "side"; readonly reason: "nothing chosen" }
  | { readonly step: "price"; readonly reason: "invalid amount" | "min above max" }
  | { readonly step: "words"; readonly reason: "no text" | "title too long" | "text too long" | "photo failed" }
  | { readonly step: "words"; readonly reason: "forbidden"; readonly word: string }
  | { readonly step: "where"; readonly reason: "no mode" | "no area" | "no payment" | "no network" }
  | { readonly step: "audience"; readonly reason: "nobody chosen" };

export type DraftPage = {
  readonly draft: OfferDraft;
  /** It was here before this visit. */
  readonly restored: boolean;
  /** In the order of the steps. Show one only after its step was left. Nothing left: ready to publish. */
  readonly problems: readonly DraftProblem[];
  /** As one of those who get it sees it. Null until type, side and price are there. */
  readonly preview: OfferCard | null;
};

/** `"new"`, or the id of the offer of mine that is being edited. */
export type DraftId = Id;

export type DraftsModel = {
  /** Null when the offer cannot be edited, because it ended or is not mine. */
  useDraft(id: DraftId): DraftPage | null;
  /** Saved at once, so it survives closing the app. */
  change(id: DraftId, changes: Partial<OfferDraft>): void;
  /** Adds those that fit and says what was wrong with the others. Uploads start right away. */
  addPhotos(id: DraftId, photos: readonly PickedPhoto[]): Promise<readonly (PhotoProblem | "too many")[]>;
  removePhoto(id: DraftId, photoId: Id): void;
  /** The first photo is on the card. */
  movePhoto(id: DraftId, photoId: Id, to: number): void;
  retryPhoto(id: DraftId, photoId: Id): void;
  discard(id: DraftId): void;
  /** Sends in the background. The value is the offer. */
  publish(id: DraftId): Outcome<{ readonly reason: "problems"; readonly problems: readonly DraftProblem[] }, Id>;
};

export function emptyDraft(currency: Currency, language: Language): OfferDraft {
  return {
    type: null,
    side: null,
    price: { mode: "amount", amount: "", min: "", max: "", currency, per: null, premium: 0 },
    title: "",
    text: "",
    photos: [],
    inPerson: false,
    remote: false,
    areas: [],
    payments: [],
    languages: [language],
    audience: { to: null, clubs: [] },
  };
}

/** Bitcoin is paid for in cash, and cash needs a meeting. What was chosen for another type stays saved. */
export function possibleDraft(draft: OfferDraft): OfferDraft {
  const payments = possiblePayments(draft);
  return draft.type === "bitcoin" ? { ...draft, inPerson: true, remote: false, payments } : { ...draft, payments };
}

/** Of a bitcoin offer only the network is a choice. */
export const possiblePayments = ({ type, payments }: Pick<OfferDraft, "type" | "payments">): readonly Payment[] =>
  type === "bitcoin" ? ["cash", ...payments.filter(isNetwork)] : readPayments(payments);

/** For editing. The photos keep their ids. */
export function draftOf(
  offer: Omit<OfferDetail, "footer">,
  audience: AudienceChoice,
  uriOf: (photoId: Id) => string,
  currency: Currency,
): OfferDraft {
  const { type, side, title, text, price, areas, remote, payments, languages, photos } = offer;
  const { price: blank } = emptyDraft(currency, "other");
  return {
    type,
    side,
    price: { ...blank, ...priceDraftOf(price) } as PriceDraft,
    title,
    text,
    photos: photos.map(({ id }) => ({ id, uri: uriOf(id), state: "ready" })),
    inPerson: areas.length > 0,
    remote,
    areas,
    payments,
    languages,
    audience,
  };
}

function priceDraftOf(price: OfferPrice) {
  if (price.type !== "bitcoin") return { ...price, mode: price.type };
  const { min, max, currency, premium } = price;
  return { currency, premium, ...(min === max ? { mode: "amount", amount: max } : { mode: "range", min, max }) };
}

/** Reads "1 500,50" as "1500.50" and "12." as "12". Null when it is not an amount. */
export function readAmount(typed: string): Decimal | null {
  const text = typed.replace(/\s/g, "").replace(",", ".").replace(/\.$/, "");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(text)) return null;
  return text.replace(/^0+(?=\d)/, "");
}

/** Bitcoin is never free, also when the draft was something else before. */
export function priceModeOf({ type, price: { mode } }: Pick<OfferDraft, "type" | "price">): PriceDraft["mode"] {
  return type === "bitcoin" && mode !== "range" ? "amount" : mode;
}

/** Null while the amounts cannot be read. */
export function readPrice({ type, price }: Pick<OfferDraft, "type" | "price">): OfferPrice | null {
  const { currency, per, premium } = price;
  const mode = priceModeOf({ type, price });
  if (mode === "free" || mode === "ask") return { type: mode };
  if (mode === "amount") {
    const amount = readAmount(price.amount);
    if (amount === null) return null;
    return type === "bitcoin" ? { type, min: amount, max: amount, currency, premium } : { type: "amount", amount, currency, per };
  }
  const [min, max] = [readAmount(price.min), readAmount(price.max)];
  if (min === null || max === null || Number(min) > Number(max)) return null;
  return type === "bitcoin" ? { type, min, max, currency, premium } : { type: "range", min, max, currency, per };
}

/** Everyone will see their own connection. This is the one of somebody who gets the offer. */
function connectionFor({ to, clubs }: AudienceChoice, known: Connection | null, myClubs: AudienceFacts["clubs"]): Connection {
  if (to === "friends of friends" && known) return known;
  const club = to === null && myClubs.find(({ circle }) => clubs.includes(circle));
  return club ? { via: "club", ...club } : { via: "friend", circle: "preview" };
}

/** `known` is a connection through somebody I know, for an offer that goes further than to my friends. */
export function previewOf(
  draft: OfferDraft,
  {
    avatar,
    photo,
    known,
    clubs,
  }: {
    readonly avatar: string;
    readonly photo: Photo | null;
    readonly known: Connection | null;
    readonly clubs: AudienceFacts["clubs"];
  },
): OfferCard | null {
  const { type, side, title, text, inPerson, areas, remote, payments, languages } = draft;
  const price = readPrice(draft);
  if (!type || !side || !price) return null;
  return {
    id: "preview",
    avatar,
    connections: [connectionFor(draft.audience, known, clubs)],
    type,
    side,
    title: type === "bitcoin" ? "" : title.trim(),
    text: text.trim(),
    price,
    areas: inPerson ? areas : [],
    remote,
    payments,
    languages,
    status: "active",
    photo,
    age: { unit: "today" },
    saved: false,
    chatId: null,
    mine: true,
  };
}

export function draftProblems(draft: OfferDraft): readonly DraftProblem[] {
  const { type, side, title, text, photos, inPerson, remote, areas, audience } = draft;
  const word = forbiddenWord(`${title} ${text}`);
  const problems: (DraftProblem | false)[] = [
    type === null && { step: "type", reason: "nothing chosen" },
    side === null && { step: "side", reason: "nothing chosen" },
    priceProblem(draft),
    type !== "bitcoin" && !title.trim() && !text.trim() && { step: "words", reason: "no text" },
    word !== null && { step: "words", reason: "forbidden", word },
    title.length > MAX_TITLE && { step: "words", reason: "title too long" },
    text.length > MAX_DESCRIPTION && { step: "words", reason: "text too long" },
    photos.some(({ state }) => state === "failed") && { step: "words", reason: "photo failed" },
    !inPerson && !remote && { step: "where", reason: "no mode" },
    inPerson && areas.length === 0 && { step: "where", reason: "no area" },
    moneyOf(draft).length === 0 && !isFree(draft) && { step: "where", reason: "no payment" },
    type === "bitcoin" && networksOf(draft).length === 0 && { step: "where", reason: "no network" },
    audience.to === null && audience.clubs.length === 0 && { step: "audience", reason: "nobody chosen" },
  ];
  return problems.filter((problem) => problem !== false);
}

const isNetwork = (payment: Payment): payment is BitcoinNetwork => payment === "onchain" || payment === "lightning";

/** How the bitcoin itself is sent is another question than how it is paid for. */
export const networksOf = ({ type, payments }: Pick<OfferDraft, "type" | "payments">) =>
  type === "bitcoin" ? payments.filter(isNetwork) : [];
export const moneyOf = ({ type, payments }: Pick<OfferDraft, "type" | "payments">) =>
  type === "bitcoin" ? payments.filter((payment) => !isNetwork(payment)) : payments;

function isFree({ type, price }: OfferDraft): boolean {
  return type !== "bitcoin" && price.mode === "free";
}

function priceProblem(draft: OfferDraft): DraftProblem | false {
  if (readPrice(draft)) return false;
  const [min, max] = [readAmount(draft.price.min), readAmount(draft.price.max)];
  const isRange = priceModeOf(draft) === "range";
  return { step: "price", reason: isRange && min !== null && max !== null ? "min above max" : "invalid amount" };
}

import type { Area, BitcoinTerms, Decimal, Offer as CoreOffer, Payment, Price } from "@vextr/core";

export type { Area, Decimal, Money, Payment, Price } from "@vextr/core";

/** Opaque. Use it as a key, in routes and in actions, never on screen. */
export type Id = string;

/** Unix seconds, everywhere in the model. */
export type Seconds = number;

/** Somebody from my own contacts, friends or follows, under the name I know. */
export type NamedPerson = { readonly id: Id; readonly name: string };

/** 7 random looking bytes as hex that pick the drawing of a hidden person. They belong to one offer or one request, never to a person. */
export type AvatarSeed = string;

/** Draw the blurhash and pass the photo to `photos.usePhoto` to get the picture itself. */
export type Photo = {
  readonly id: Id;
  readonly width: number;
  readonly height: number;
  readonly blurhash: string | null;
};

/** A file on this device, from the camera or the library. Location data is removed by the model. */
export type PickedPhoto = { readonly uri: string; readonly width: number; readonly height: number };

export type PhotoProblem = "too large" | "unreadable";

/** Offers show only a coarse age. */
export type Age =
  | { readonly unit: "today" | "this week" | "last week" | "older" }
  | { readonly unit: "weeks"; readonly count: number };

export type Language = "cs" | "sk" | "en" | "other";

export type Currency = "CZK" | "EUR" | "USD";

/**
 * How an offer reached me, or how somebody who asked about my offer is connected to me. The words differ: `contact` is
 * "You both have Eva's number" on an offer and "Is Eva, or has Eva's number" on a request, because the proof cannot tell
 * the two apart. Nobody vouches for anybody.
 */
export type Connection =
  /** One of my friends. The app does not know which one. */
  | { readonly via: "friend"; readonly circle: Id }
  | { readonly via: "my number"; readonly circle: Id }
  | { readonly via: "contact"; readonly circle: Id; readonly person: PersonToAsk }
  | { readonly via: "friend of"; readonly circle: Id; readonly person: PersonToAsk }
  /** `picture` comes from the club link, so anyone could have written it. */
  | { readonly via: "club"; readonly circle: Id; readonly name: string; readonly picture: Photo | null }
  /** Only on requests: the person could read the offer, and nothing more is certain. */
  | { readonly via: "unproven" };

/** `phone` opens my own call or message app. Null for a friend from nostr or a QR code. */
export type PersonToAsk = NamedPerson & { readonly phone: string | null };

/** Amounts of a bitcoin offer are what is paid for the bitcoin. A `min` of "0" reads as "up to". */
export type OfferPrice =
  | Price
  | {
      readonly type: "bitcoin";
      readonly currency: string;
      readonly min: Decimal;
      readonly max: Decimal;
      /** Percent above or below the market. */
      readonly premium: BitcoinTerms["premium"];
    };

export type OfferType = CoreOffer["type"];
/** What the author does. `sell` also stands for offering a service, `buy` for needing one. */
export type Side = CoreOffer["side"];
export type OfferStatus = CoreOffer["status"];

/** What every place shows of an offer: the card, the page, the preview and the chat. */
export type OfferSummary = {
  readonly type: OfferType;
  readonly side: Side;
  /** Empty for bitcoin. */
  readonly title: string;
  readonly text: string;
  readonly price: OfferPrice;
  /** Places to meet. Empty when the author does not meet in person. */
  readonly areas: readonly Area[];
  readonly remote: boolean;
  /** For bitcoin this also says how the bitcoin is sent: `lightning`, `onchain`. */
  readonly payments: readonly Payment[];
  readonly languages: readonly Language[];
  readonly status: OfferStatus;
};

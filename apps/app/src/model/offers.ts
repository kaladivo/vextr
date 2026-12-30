import type { ChatRow } from "./chats";
import type { OfferCard, Page } from "./market";
import type { Id, NamedPerson, Photo, Seconds } from "./shared";

/** How far the current version of an offer of mine got. The numbers are messages, not people. */
export type Publishing =
  | { readonly state: "sending"; readonly sent: number; readonly total: number }
  | { readonly state: "sent"; readonly at: Seconds }
  /** Tries again by itself. `isRetrying` is true while it does. */
  | { readonly state: "some servers silent"; readonly servers: readonly string[]; readonly isRetrying: boolean }
  | { readonly state: "waiting for connection" };

export type Audience = {
  readonly to: "friends" | "friends of friends" | null;
  readonly clubs: readonly { readonly circle: Id; readonly name: string }[];
};

export type MyOfferCard = OfferCard & {
  readonly audience: Audience;
  readonly publishing: Publishing;
  /** Requests that wait for my answer. */
  readonly newRequests: number;
  /** Moves forward by itself while the app is used. Says nothing about a paused offer. */
  readonly endsAt: Seconds;
};

export type MyOffers = {
  readonly active: readonly MyOfferCard[];
  readonly paused: readonly MyOfferCard[];
  readonly ended: readonly MyOfferCard[];
};

export type MyOffer = MyOfferCard & {
  readonly photos: readonly Photo[];
  /** Everyone who asked, those who wait first. */
  readonly chats: readonly ChatRow[];
};

/** What the "who sees it" step has to know. */
export type AudienceFacts = {
  readonly friends: number;
  /** Saved numbers that are not left out. */
  readonly contacts: number;
  /** People could guess that an offer is mine. */
  readonly hasFewFriends: boolean;
  readonly clubs: readonly { readonly circle: Id; readonly name: string; readonly picture: Photo | null }[];
  readonly leftOut: readonly NamedPerson[];
  /** One operator runs all directories and could read offers to friends of friends. */
  readonly hasOneOperator: boolean;
};

export type OffersModel = {
  /** Newest first. */
  useMyOffers(): MyOffers;
  useMyOffer(id: Id): Page<"offer", MyOffer>;
  useAudience(): AudienceFacts;
  /** Readers stop seeing it until `resume`. */
  pause(id: Id): void;
  resume(id: Id): void;
  /** For good. */
  end(id: Id): void;
  renew(id: Id): void;
};

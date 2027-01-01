import type { ChatRow } from "./chats";
import type { AudienceChoice } from "./drafts";
import type { OfferCard, Page } from "./market";
import type { Id, NamedPerson, Photo, Seconds } from "./shared";

/** How far the current version of an offer of mine got. The numbers are messages, not people. */
export type Publishing =
  | { readonly state: "sending"; readonly sent: number; readonly total: number }
  | { readonly state: "sent"; readonly at: Seconds }
  /** Tries again by itself. `isRetrying` is true while it does. */
  | { readonly state: "some servers silent"; readonly servers: readonly string[]; readonly isRetrying: boolean }
  | { readonly state: "waiting for connection" }
  /** Sent, but no server has one of its photos yet. Known only on the device that added it. */
  | { readonly state: "photos missing" }
  /** Nobody could receive it. It goes out by itself as soon as somebody can. */
  | { readonly state: "nobody yet" };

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
  /** Without those who are left out. */
  readonly friends: number;
  /** Saved numbers that are not left out. */
  readonly contacts: number;
  /** Like `People.reach`. */
  readonly reach: number | null;
  /** People could guess that an offer is mine. */
  readonly hasFewFriends: boolean;
  readonly clubs: readonly { readonly circle: Id; readonly name: string }[];
  readonly leftOut: readonly NamedPerson[];
  /** One operator runs the verifier and all directories and could read offers to friends of friends. */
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

/** Whether the offer is sent to anyone. Nobody can tell if a contact or a club has somebody who reads it. */
export function hasReceivers({ to, clubs }: AudienceChoice, facts: Pick<AudienceFacts, "friends" | "contacts" | "clubs">): boolean {
  if (to !== null && facts.friends > 0) return true;
  if (to === "friends of friends" && facts.contacts > 0) return true;
  return facts.clubs.some(({ circle }) => clubs.includes(circle));
}

import type { About, Me, Notifications, Preferences, Waking } from "../account";
import type { Access, AppStatus, Notice } from "../app";
import type { Chat, MessageRow } from "../chats";
import type { Club } from "../clubs";
import type { AudienceChoice, OfferDraft } from "../drafts";
import type { Filters } from "../filters";
import type { MyCode } from "../invites";
import type { HiddenBy, HiddenCircle, OfferCard, SetupCard } from "../market";
import type { Network } from "../network";
import type { Follow, Follows, NostrLogin, PrivateLists } from "../nostr";
import type { MyOfferCard, Publishing } from "../offers";
import type { FriendQuestion, FriendSource } from "../people";
import type { Contacts, Countries, Lookup, Verification } from "../phone";
import type { LoadedPhoto } from "../photos";
import type { Session } from "../session";
import type { Id, NamedPerson, Photo, Seconds } from "../shared";

/** An offer of somebody else. */
export type StoredOffer = OfferCard & {
  readonly photos: readonly Photo[];
  readonly endsAt: Seconds;
  readonly hiddenBy: HiddenBy | null;
  readonly coolingDownUntil: Seconds | null;
};

export type StoredMyOffer = Omit<MyOfferCard, "newRequests" | "publishing" | "audience"> & {
  readonly photos: readonly Photo[];
  readonly audience: AudienceChoice;
  readonly publishing: Publishing;
};

export type StoredChat = Omit<Chat, "next" | "safety" | "unsent"> & {
  readonly messages: readonly MessageRow[];
};

/** A saved contact, a friend, or both. */
export type StoredPerson = NamedPerson & {
  readonly number: string | null;
  readonly npub: string | null;
  readonly leftOut: boolean;
  /** The number was looked up, so it connects me to others. */
  readonly connects: boolean;
  /** Null for a contact who is not on Vextr. */
  readonly friend: { readonly sources: readonly FriendSource[]; readonly isWaiting: boolean; readonly friendStep: number | null } | null;
};

export type DemoState = {
  readonly status: AppStatus;
  /** Typed text, by chat. */
  readonly unsent: Readonly<Record<Id, string>>;
  readonly session: Session;
  readonly camera: Access;
  readonly openedNotice: Notice | null;

  readonly verification: Verification;
  readonly countries: Countries | null;
  readonly contacts: Exclude<Contacts["state"], "ready"> | "ready" | "limited";
  readonly people: readonly StoredPerson[];
  /** What the system gives once it is asked for the contacts. */
  readonly addressBook: readonly StoredPerson[];
  readonly questions: readonly FriendQuestion[];
  readonly blocked: readonly NamedPerson[];
  readonly lookup: Lookup;
  readonly nostr: NostrLogin;
  readonly follows: Exclude<Follows, { state: "ready" }> | { readonly state: "ready"; readonly all: readonly Follow[] };
  readonly privateLists: PrivateLists;
  readonly myCode: MyCode;

  readonly filters: Filters;
  /** Newest first. */
  readonly offers: readonly StoredOffer[];
  /** Behind the "new offers" pill. */
  readonly arriving: readonly StoredOffer[];
  readonly hiddenCircles: readonly HiddenCircle["connection"][];
  readonly crowded: ReadonlySet<Id>;
  readonly capped: ReadonlySet<Id>;
  /** For the first time, so nothing is known yet. */
  readonly isLoading: boolean;
  readonly refreshing: boolean;
  readonly setup: readonly SetupCard[];

  readonly myOffers: readonly StoredMyOffer[];
  readonly drafts: Readonly<Record<Id, { readonly draft: OfferDraft; readonly restored: boolean }>>;
  /** Newest first. */
  readonly chats: readonly StoredChat[];
  readonly clubs: readonly Omit<Club, "myOffers">[];

  readonly me: Me;
  readonly isBackedUp: boolean;
  readonly notifications: Notifications;
  readonly waking: Waking | null;
  readonly preferences: Preferences;
  readonly about: About;
  readonly network: Network;
  readonly rate: "known" | "unknown" | "loading";
  /** What is not simply one of the sample pictures. */
  readonly photos: Readonly<Record<Id, { readonly photo: Photo; readonly loaded: LoadedPhoto }>>;
};

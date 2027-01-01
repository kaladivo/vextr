import type { Model } from "./model";

/** `require` keeps the other side out of the bundle. Expo replaces the variable only when it is written like this. */
export const model: Model = process.env.EXPO_PUBLIC_DEMO
  ? (require("./demo") as typeof import("./demo")).createDemo(process.env.EXPO_PUBLIC_DEMO)
  : (require("@/engine") as typeof import("@/engine")).createEngine();

export const { useStatus, useBadges, useCamera, useOpenedNotice } = model.app;
export const { useSession } = model.session;
export const { useVerification, useCountries, useContacts, useReview, useLookup } = model.phone;
export const { useLogin, useFollows, usePrivateLists } = model.nostr;
export const { useMyCode } = model.invites;
export const { useMarket, useFilters, useMatches, useCrowd, useOffer, useHiddenCircles, useHiddenOffers, useReportReach, useSetup } = model.market;
export const { useMyOffers, useMyOffer, useAudience } = model.offers;
export const { useDraft } = model.drafts;
export const { useChats, useChat, useMessages, useUnsent } = model.chats;
export const { useMyDetails } = model.reveal;
export const { usePeople, useFriends, useConnecting, useBlocked, useFriend } = model.people;
export const { useClubs, useClub } = model.clubs;
export const { useMe, useBackedUp, useRecoveryKey, useNotifications, useWaking, usePreferences, useAbout } = model.account;
export const { useNetwork } = model.network;
export const { useRate } = model.prices;
export const { usePhoto, useContactPicture, usePendingPictures } = model.photos;
export const { usePlaces } = model.places;

export * from "./account";
export * from "./app";
export * from "./chats";
export * from "./clubs";
export * from "./drafts";
export * from "./filters";
export * from "./invites";
export * from "./market";
export type * from "./model";
export * from "./network";
export * from "./nostr";
export * from "./offers";
export type * from "./outcome";
export * from "./people";
export * from "./phone";
export * from "./photos";
export * from "./places";
export * from "./prices";
export * from "./reveal";
export * from "./shared";
export * from "./trade";

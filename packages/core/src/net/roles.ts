import type { RelayUrl } from "./url";

export type RelayRoles = {
  /** Carry the inboxes of `D` keys. */
  readonly inbox: readonly RelayUrl[];
  /** Carry pointers, bodies and chats. */
  readonly market: readonly RelayUrl[];
};

/** Pinned in the app, so that no server can move everyone to relays it can watch. */
export const DEFAULT_ROLES: RelayRoles = {
  inbox: ["wss://relay.nostr.net", "wss://nostr.linky.fit"],
  market: ["wss://nos.lol", "wss://nostr.linky.fit", "wss://nostr.eu.freedomrelay.dev"],
};

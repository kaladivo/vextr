import type { RelayProbe } from "./probe";
import type { RelayUrl } from "./url";

export type RelayRoles = {
  /** Carry the inboxes of `D` keys. */
  readonly inbox: readonly RelayUrl[];
  /** Carry pointers, bodies and chats. */
  readonly market: readonly RelayUrl[];
};

/** Until a directory recommends others. */
export const DEFAULT_ROLES: RelayRoles = {
  inbox: ["wss://relay.nostr.net", "wss://nostr.linky.fit"],
  market: ["wss://nos.lol", "wss://nostr.linky.fit", "wss://nostr.eu.freedomrelay.dev"],
};

const MIN_INBOX_RELAYS = 2;

/**
 * Relays that gate reads carry `D` inboxes and nothing else, because they serve one key per connection. Open relays
 * carry the market, and inboxes only when there are fewer than two gated ones.
 */
export function assignRoles(probes: readonly RelayProbe[]): RelayRoles {
  const withAccess = (access: string) =>
    probes.flatMap((probe) => (probe.usable && probe.access === access ? [probe.relay] : []));
  const gated = withAccess("gated");
  const open = withAccess("open");
  const missing = Math.max(0, MIN_INBOX_RELAYS - gated.length);
  return { inbox: [...gated, ...open.slice(0, missing)], market: open };
}

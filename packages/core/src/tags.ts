import { tagValue, tagValues, type EventTemplate, type Tag } from "./event";
import { parseRelayUrl, type RelayUrl } from "./net/url";
import { check, readIntText } from "./parse";

const MAX_RELAYS = 5;

type Tagged = Pick<EventTemplate, "tags">;

export function relayTags(relays: readonly RelayUrl[]): Tag[] {
  return relays.slice(0, MAX_RELAYS).map((relay) => ["relay", relay]);
}

export function readRelays(event: Tagged): RelayUrl[] {
  return readRelayList(tagValues(event, "relay"));
}

/** Skips addresses this client cannot use and fails when none is left. */
export function readRelayList(values: readonly unknown[]): RelayUrl[] {
  const relays = new Set(values.flatMap((value) => parseRelayUrl(value) ?? []));
  check(relays.size > 0, "relays");
  return [...relays].slice(0, MAX_RELAYS);
}

/** All values in one tag, as in NIP-69. No tag without a value. */
export function listTag(name: string, values: readonly string[]): Tag[] {
  return values.length > 0 ? [[name, ...values]] : [];
}

/** Null when the tag is missing. */
export function optionalTag<T>(event: Tagged, name: string, read: (value: string) => T): T | null {
  const value = tagValue(event, name);
  return value === undefined ? null : read(value);
}

export function expirationTag(expiresAt: number): Tag {
  return ["expiration", String(expiresAt)];
}

/** Null when the event never expires. */
export function readExpiration(event: Tagged): number | null {
  return optionalTag(event, "expiration", (value) => readIntText(value, "expiration"));
}

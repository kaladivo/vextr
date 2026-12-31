import { decode, npubEncode } from "nostr-tools/nip19";
import { check, parsed, readText } from "./parse";
import type { Hex } from "./secp";

export type TelIdentifier = `tel:+${string}`;
export type NostrIdentifier = `nostr:${string}`;
export type Identifier = TelIdentifier | NostrIdentifier;

function isTel(value: string): value is TelIdentifier {
  return /^tel:\+[1-9]\d{6,14}$/.test(value);
}

function isNostr(value: string): value is NostrIdentifier {
  return /^nostr:[0-9a-f]{64}$/.test(value);
}

/** These accept only the canonical form, which is the only form that is ever hashed or sent. */
export function readTel(value: unknown): TelIdentifier {
  const text = readText(value, "phone");
  check(isTel(text), "phone");
  return text;
}

export function readNostr(value: unknown): NostrIdentifier {
  const text = readText(value, "npub");
  check(isNostr(text), "npub");
  return text;
}

export function parseIdentifier(value: unknown): Identifier | null {
  return parsed(() => readTel(value)) ?? parsed(() => readNostr(value));
}

/** Reads an npub, an nprofile or a hex key, with or without the `nostr:` prefix. Rejects an nsec. */
export function nostrIdentifier(input: string): NostrIdentifier | null {
  const text = input
    .trim()
    .replace(/^nostr:/i, "")
    .toLowerCase();
  const pubkey = /^[0-9a-f]{64}$/.test(text) ? text : decodePubkey(text);
  const identifier = `nostr:${pubkey}`;
  return isNostr(identifier) ? identifier : null;
}

function decodePubkey(text: string): Hex | null {
  try {
    const decoded = decode(text);
    if (decoded.type === "npub") return decoded.data;
    return decoded.type === "nprofile" ? decoded.data.pubkey : null;
  } catch {
    return null;
  }
}

export function pubkeyOf(identifier: NostrIdentifier): Hex {
  return identifier.slice("nostr:".length);
}

export function toNpub(pubkey: Hex): string {
  return npubEncode(pubkey);
}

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

/**
 * Reads a number as people write it. A local number needs the country calling code of the device, such as "420".
 * Handles the leading 0 used in most of Europe. Numbers from countries with other trunk prefixes must come with a plus.
 */
export function telIdentifier(input: string, callingCode?: string): TelIdentifier | null {
  const compact = input.replace(/[\s\-./()\u00a0\u2011]/g, "");
  const international = compact.replace(/^00/, "+");
  // Italian numbers keep their leading 0 after the calling code.
  const local = callingCode === "39" ? compact : compact.replace(/^0/, "");
  const number = international.startsWith("+") ? international : `+${callingCode ?? ""}${local}`;
  const identifier = `tel:${number}`;
  return (international.startsWith("+") || callingCode) && isTel(identifier) ? identifier : null;
}

const SHARED_NUMBERS = [
  /^800/,
  /^420(8|90|97)/,
  /^421(800|85|900)/,
  /^1(800|888|877|866|855|844|833)/,
  /^(31|32|34|39|40|41|43|48|49|351|359|385|386)800/,
  /^(33|36|44|45)80/,
  /^34900/,
  /^3531800/,
];

/** Emergency, information, toll-free and premium numbers sit in many phone books and connect strangers. Never look them up. */
export function isPersonalNumber(identifier: TelIdentifier): boolean {
  const digits = identifier.slice("tel:+".length);
  const longEnough = /^42[01]/.test(digits) ? digits.length === 12 : digits.length >= 9;
  return longEnough && !SHARED_NUMBERS.some((pattern) => pattern.test(digits));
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

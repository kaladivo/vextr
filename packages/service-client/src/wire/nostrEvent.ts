import { schnorr } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { toBase64 } from "./encoding";

export interface EventTemplate {
  kind: number;
  created_at: number;
  tags: string[][];
  content: string;
}

export interface NostrEvent extends EventTemplate {
  id: string;
  pubkey: string;
  sig: string;
}

const HEX_64 = /^[0-9a-f]{64}$/;
const HEX_128 = /^[0-9a-f]{128}$/;

export const isHexKey = (value: unknown): value is string =>
  typeof value === "string" && HEX_64.test(value);

export const publicKeyOf = (secretKey: Uint8Array): string =>
  bytesToHex(schnorr.getPublicKey(secretKey));

const eventHash = (event: EventTemplate & { pubkey: string }): Uint8Array =>
  sha256(
    utf8ToBytes(
      JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]),
    ),
  );

export function signEvent(template: EventTemplate, secretKey: Uint8Array): NostrEvent {
  const { kind, created_at, tags, content } = template;
  const unsigned = { kind, created_at, tags, content, pubkey: publicKeyOf(secretKey) };
  const hash = eventHash(unsigned);
  return { ...unsigned, id: bytesToHex(hash), sig: bytesToHex(schnorr.sign(hash, secretKey)) };
}

export function hasValidSignature(event: NostrEvent): boolean {
  const hash = eventHash(event);
  if (bytesToHex(hash) !== event.id) return false;
  try {
    return schnorr.verify(hexToBytes(event.sig), hash, hexToBytes(event.pubkey));
  } catch {
    return false;
  }
}

/** The value of the `Authorization` header in NIP-98. */
export const authorizationHeader = (event: NostrEvent): string =>
  `Nostr ${toBase64(utf8ToBytes(JSON.stringify(event)))}`;

/** Checks the shape only, not the signature. */
export function isNostrEvent(value: unknown): value is NostrEvent {
  if (typeof value !== "object" || value === null) return false;
  const event = value as Record<keyof NostrEvent, unknown>;
  return (
    isHexKey(event.id) &&
    isHexKey(event.pubkey) &&
    typeof event.sig === "string" &&
    HEX_128.test(event.sig) &&
    Number.isSafeInteger(event.kind) &&
    Number.isSafeInteger(event.created_at) &&
    typeof event.content === "string" &&
    Array.isArray(event.tags) &&
    event.tags.every((tag) => Array.isArray(tag) && tag.every((entry) => typeof entry === "string"))
  );
}

export const tagValues = (event: EventTemplate, name: string): string[] =>
  event.tags.filter((tag) => tag[0] === name).map((tag) => tag[1] ?? "");

/** Undefined when the tag is missing or repeated, so nothing can hide behind a duplicate. */
export function singleTag(event: EventTemplate, name: string): string | undefined {
  const values = tagValues(event, name);
  return values.length === 1 ? values[0] : undefined;
}

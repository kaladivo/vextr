import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { parsed, check, readArray, readFields, readHex, readInt, readText } from "./parse";
import { bytesToHex, hexToBytes, type Hex, type KeyPair, type Secp } from "./secp";

export type Tag = readonly string[];

export type EventTemplate = {
  readonly kind: number;
  readonly created_at: number;
  readonly tags: readonly Tag[];
  readonly content: string;
};

/** An unsigned event with its author and id. It travels only inside seals. */
export type Rumor = EventTemplate & { readonly pubkey: Hex; readonly id: Hex };

export type NostrEvent = Rumor & { readonly sig: Hex };

function eventHash(event: EventTemplate & { readonly pubkey: Hex }): Uint8Array {
  const { pubkey, created_at, kind, tags, content } = event;
  return sha256(utf8ToBytes(JSON.stringify([0, pubkey, created_at, kind, tags, content])));
}

export function eventId(event: EventTemplate & { readonly pubkey: Hex }): Hex {
  return bytesToHex(eventHash(event));
}

export function toRumor(template: EventTemplate, pubkey: Hex): Rumor {
  const { kind, created_at, tags, content } = template;
  const unsigned = { pubkey, created_at, kind, tags, content };
  return { id: eventId(unsigned), ...unsigned };
}

export function signEvent(secp: Secp, template: EventTemplate, author: KeyPair): NostrEvent {
  const rumor = toRumor(template, author.pk);
  return { ...rumor, sig: bytesToHex(secp.sign(hexToBytes(rumor.id), author.sk)) };
}

const genuine = new WeakSet<NostrEvent>();

/** Checks the id and the signature. Remembers what passed, because the pool and `openWrap` check the same event. */
export function verifyEvent(secp: Secp, event: NostrEvent): boolean {
  if (genuine.has(event)) return true;
  const hash = eventHash(event);
  const valid = bytesToHex(hash) === event.id && hasValidSignature(secp, event, hash);
  if (valid) genuine.add(event);
  return valid;
}

function hasValidSignature(secp: Secp, { sig, pubkey }: NostrEvent, hash: Uint8Array): boolean {
  try {
    return secp.verify(hexToBytes(sig), hash, hexToBytes(pubkey));
  } catch {
    // A native module may throw where noble answers false.
    return false;
  }
}

export function readTag(value: unknown): Tag {
  const tag = readArray(value, "tag", (item) => readText(item, "tag item"));
  check(tag.length > 0, "empty tag");
  return tag;
}

function readRumorShape(value: unknown): Rumor {
  const fields = readFields(value, "event");
  return {
    id: readHex(fields.id, "id"),
    pubkey: readHex(fields.pubkey, "pubkey"),
    created_at: readInt(fields.created_at, "created_at"),
    kind: readInt(fields.kind, "kind", 0, 65535),
    tags: readArray(fields.tags, "tags", readTag),
    content: readText(fields.content, "content"),
  };
}

/**
 * Checks the shape only. Call `verifyEvent` before trusting it. Has no size limits, because an odd event that a stranger
 * stored must not look like a fault of the relay. `openWrap` drops what is too large.
 */
export function parseEvent(value: unknown): NostrEvent | null {
  return parsed(() => {
    const rumor = readRumorShape(value);
    return { ...rumor, sig: readHex(readFields(value, "event").sig, "sig", 64) };
  });
}

/** Checks the shape and the id. Rejects a signed event, which must never appear as a rumor. */
export function parseRumor(value: unknown): Rumor | null {
  return parsed(() => {
    const rumor = readRumorShape(value);
    check(readFields(value, "event").sig === undefined, "rumor is signed");
    check(eventId(rumor) === rumor.id, "rumor id");
    return rumor;
  });
}

type Tagged = Pick<EventTemplate, "tags">;

export function findTag(event: Tagged, name: string): Tag | undefined {
  return event.tags.find((tag) => tag[0] === name);
}

export function tagValue(event: Tagged, name: string): string | undefined {
  return findTag(event, name)?.[1];
}

export function tagValues(event: Tagged, name: string): string[] {
  return event.tags.flatMap(([key, value]) => (key === name && value !== undefined ? [value] : []));
}

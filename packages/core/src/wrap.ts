import { utf8ToBytes } from "@noble/hashes/utils.js";
import { parseEvent, parseRumor, signEvent, toRumor, verifyEvent } from "./event";
import type { EventTemplate, NostrEvent, Rumor } from "./event";
import { KIND } from "./kinds";
import { conversationKey, freshConversationKey, nip44Decrypt, nip44Encrypt } from "./nip44";
import { check, Invalid, readJson } from "./parse";
import { randomBelow, randomKeyPair, type Hex, type KeyPair, type Secp } from "./secp";
import { expirationTag, readExpiration } from "./tags";
import { WRAP_NOISE } from "./time";

/** The default limit of strfry. Many relays refuse larger events. */
const MAX_WRAP_BYTES = 65_536;
/** A wrap of the largest rumor has about half the size relays accept. */
const MAX_RUMOR_BYTES = 16_384;

export type WrapOptions = {
  readonly author: KeyPair;
  readonly to: Hex;
  readonly now: number;
  /** Asks relays to drop the wrap. Defaults to the expiration inside the rumor, which is the one receivers obey. */
  readonly relayExpiry?: number;
};

export function fitsWrap(rumor: Rumor): boolean {
  return byteLength(JSON.stringify(rumor)) <= MAX_RUMOR_BYTES;
}

/** Throws `Invalid` when receivers would drop the message for its size. */
export function wrapRumor(
  secp: Secp,
  template: EventTemplate,
  { author, to, now, relayExpiry }: WrapOptions,
): { readonly wrap: NostrEvent; readonly rumor: Rumor } {
  const rumor = toRumor(template, author.pk);
  check(fitsWrap(rumor), "message too large");
  const seal = signEvent(
    secp,
    {
      kind: KIND.seal,
      created_at: now - randomBelow(WRAP_NOISE),
      tags: [],
      content: nip44Encrypt(JSON.stringify(rumor), conversationKey(secp, author, to)),
    },
    author,
  );
  const once = randomKeyPair(secp);
  const expiry = relayExpiry ?? readExpiration(rumor);
  const wrap = signEvent(
    secp,
    {
      kind: KIND.wrap,
      created_at: now - randomBelow(WRAP_NOISE),
      // Noise, because one exact expiry on fifty wraps would show that they carry one offer.
      tags: [["p", to], ...(expiry === null ? [] : [expirationTag(expiry + randomBelow(WRAP_NOISE))])],
      content: nip44Encrypt(JSON.stringify(seal), freshConversationKey(secp, once.sk, to)),
    },
    once,
  );
  return { wrap, rumor };
}

export type OpenError =
  | "not a wrap"
  | "too large"
  | "other recipient"
  | "wrap signature"
  | "wrap content"
  | "seal"
  | "seal signature"
  | "seal content"
  | "rumor"
  | "author"
  | "expired";

export type Opened =
  { readonly rumor: Rumor; readonly error: null } | { readonly rumor: null; readonly error: OpenError };

/** Runs every receiver check. The author of the returned rumor is proven. Callers remove duplicates by `rumor.id`. */
export function openWrap(secp: Secp, wrap: NostrEvent, reader: KeyPair, now: number): Opened {
  try {
    return { rumor: readWrap(secp, wrap, reader, now), error: null };
  } catch (error) {
    if (error instanceof OpenFailure) return { rumor: null, error: error.reason };
    throw error;
  }
}

class OpenFailure extends Error {
  constructor(readonly reason: OpenError) {
    super(reason);
  }
}

function expect(condition: boolean, reason: OpenError): asserts condition {
  if (!condition) throw new OpenFailure(reason);
}

function readWrap(secp: Secp, wrap: NostrEvent, reader: KeyPair, now: number): Rumor {
  expect(wrap.kind === KIND.wrap, "not a wrap");
  expect(byteLength(JSON.stringify(wrap)) <= MAX_WRAP_BYTES, "too large");
  expect(
    wrap.tags.some(([name, value]) => name === "p" && value === reader.pk),
    "other recipient",
  );
  expect(verifyEvent(secp, wrap), "wrap signature");

  const seal = attempt("wrap content", () =>
    parseEvent(readJson(nip44Decrypt(wrap.content, freshConversationKey(secp, reader.sk, wrap.pubkey)), "seal")),
  );
  // NIP-59 allows no tags on a seal, NIP-17 allows an expiration.
  expect(seal?.kind === KIND.seal && seal.tags.every(([name]) => name === "expiration"), "seal");
  expect(verifyEvent(secp, seal), "seal signature");

  const text = attempt("seal content", () => nip44Decrypt(seal.content, conversationKey(secp, reader, seal.pubkey)));
  expect(byteLength(text) <= MAX_RUMOR_BYTES, "too large");
  const rumor = attempt("seal content", () => parseRumor(readJson(text, "rumor")));
  expect(rumor !== null, "rumor");
  expect(rumor.pubkey === seal.pubkey, "author");
  for (const event of [seal, rumor]) {
    const expiry = attempt("rumor", () => readExpiration(event));
    expect(expiry === null || expiry > now, "expired");
  }
  return rumor;
}

function attempt<T>(reason: OpenError, read: () => T): T {
  try {
    return read();
  } catch (error) {
    if (error instanceof Invalid) throw new OpenFailure(reason);
    throw error;
  }
}

function byteLength(text: string): number {
  return utf8ToBytes(text).length;
}

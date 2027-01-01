import { hkdf } from "@noble/hashes/hkdf.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { circleSeed, deriveBytes, deriveKey, mailboxKey } from "./keys";
import { bytesToHex, hexToBytes, randomBytes, type Hex, type KeyPair, type Secp } from "./secp";
import { byText, sorted } from "./sorted";

/** A key shared by several people, with the MAC key only its holders can derive. */
export type Circle = { readonly key: KeyPair; readonly macKey: Uint8Array };

/** What a pointer is addressed to. */
export type TargetType = "contact" | "friend" | "mailbox" | "club";

const OUTPUT_LENGTH = 64;

/** What one directory computed for a phone number. Null while it has not answered. */
export type DirectoryOutput = { readonly domain: string; readonly output: Uint8Array | null };

/**
 * The secret of everyone who saved one phone number. Needs one entry per configured directory, in any order.
 * Null while any of them has not answered: a secret made from fewer would be weaker and would not meet anyone.
 */
export function contactSecret(outputs: readonly DirectoryOutput[]): Uint8Array | null {
  const complete = sorted(outputs, (a, b) => byText(a.domain, b.domain)).flatMap(({ output }) =>
    output?.length === OUTPUT_LENGTH ? [output] : [],
  );
  if (complete.length === 0 || complete.length < outputs.length) return null;
  return hkdf(sha256, concatBytes(...complete), utf8ToBytes("vextr/v1"), utf8ToBytes("contact-circle"), 32);
}

export function newClubSecret(): Uint8Array {
  return randomBytes(32);
}

/** The keys of a contact circle, a friend circle or a club. */
export function circleFromSecret(secp: Secp, secret: Uint8Array): Circle {
  return { key: deriveKey(secp, secret, "key"), macKey: deriveBytes(secret, "mac") };
}

/** Depends on the mailbox, so nobody can hand out the circle of another person with a mailbox of their own. */
export function friendCircle(secp: Secp, seed: Uint8Array, mailbox: Hex): Circle {
  return circleFromSecret(secp, deriveBytes(seed, `circle/${mailbox}`));
}

export type EpochKeys = { readonly seed: Uint8Array; readonly circle: Circle; readonly mailbox: KeyPair };

/** My friend circle and mailbox in one epoch. */
export function epochKeys(secp: Secp, root: Uint8Array, epochId: Hex): EpochKeys {
  const seed = circleSeed(root, epochId);
  const mailbox = mailboxKey(secp, root, epochId);
  return { seed, circle: friendCircle(secp, seed, mailbox.pk), mailbox };
}

/** Binds keys together. `type` keeps one kind of proof from serving as another. */
export function macOf(macKey: Uint8Array, keys: readonly Hex[], type: TargetType | "grant" | "direct" | "" = ""): Hex {
  return bytesToHex(hmac(sha256, macKey, concatBytes(...keys.map(hexToBytes), utf8ToBytes(type))));
}

/** Compares in constant time. */
export function sameMac(a: Hex, b: Hex): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

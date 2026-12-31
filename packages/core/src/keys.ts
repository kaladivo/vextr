import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { bech32 } from "@scure/base";
import type { Identifier } from "./identifier";
import { bytesToHex, isValidSecretKey, keyPair, randomBytes, type Hex, type KeyPair, type Secp } from "./secp";

const SALT = utf8ToBytes("vextr/v1");
const ROOT_LENGTH = 16;
const RECOVERY_PREFIX = "vextr";

export function newRoot(): Uint8Array {
  return randomBytes(ROOT_LENGTH);
}

/** One word with a checksum: `vextr1` and 32 more characters. */
export function rootToRecoveryKey(root: Uint8Array): string {
  return bech32.encode(RECOVERY_PREFIX, bech32.toWords(root));
}

/** Accepts any spacing and letter case. Null for anything that is not a whole recovery key. */
export function recoveryKeyToRoot(text: string): Uint8Array | null {
  const decoded = bech32.decodeUnsafe(text.replace(/\s/g, "").toLowerCase());
  if (decoded?.prefix !== RECOVERY_PREFIX) return null;
  const root = bech32.fromWordsUnsafe(decoded.words);
  return root?.length === ROOT_LENGTH ? root : null;
}

/** Ids of epochs, offers and generations: 16 random bytes. */
export function newId(): Hex {
  return bytesToHex(randomBytes(16));
}

/** `bytes(label)` of the spec. `secret` is the account root or the secret of a circle. */
export function deriveBytes(secret: Uint8Array, label: string, length = 32): Uint8Array {
  return hkdf(sha256, secret, SALT, utf8ToBytes(label), length);
}

/** `sk(label)` of the spec, with its public key. */
export function deriveKey(secp: Secp, secret: Uint8Array, label: string): KeyPair {
  let sk = deriveBytes(secret, label);
  for (let counter = 1; !isValidSecretKey(sk); counter++) sk = deriveBytes(secret, `${label}/${counter}`);
  return keyPair(secp, sk);
}

/** `"qr"` is the key for people who meet in person, so an account needs no phone number or npub. */
export const discoveryKey = (secp: Secp, root: Uint8Array, identifier: Identifier | "qr") =>
  deriveKey(secp, root, `discovery/${identifier}`);
/** What friends get. The keys of the circle follow from it and the mailbox, see `friendCircle`. */
export const circleSeed = (root: Uint8Array, epochId: Hex) => deriveBytes(root, `circle/${epochId}`);
export const mailboxKey = (secp: Secp, root: Uint8Array, epochId: Hex) => deriveKey(secp, root, `mailbox/${epochId}`);
export const offerKey = (secp: Secp, root: Uint8Array, offerId: Hex) => deriveKey(secp, root, `offer/${offerId}`);
export const requestKey = (secp: Secp, root: Uint8Array, offerPubkey: Hex) =>
  deriveKey(secp, root, `request/${offerPubkey}`);

export const bodyKey = (secp: Secp, root: Uint8Array, offerId: Hex, generationId: Hex) =>
  deriveKey(secp, root, `body/${offerId}/${generationId}`);

/** Signs what I report in one month. */
export const reportKey = (secp: Secp, root: Uint8Array, month: string) => deriveKey(secp, root, `report/${month}`);

/** Signs the upload and the deletion of one photo. The servers cannot tell which photos belong together. */
export const photoKey = (secp: Secp, root: Uint8Array, encryptedHash: Hex) =>
  deriveKey(secp, root, `photo/${encryptedHash}`);

export const evoluOwnerBytes = (root: Uint8Array) => deriveBytes(root, "evolu");

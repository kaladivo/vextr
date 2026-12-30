import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { HDKey } from "@scure/bip32";
import { entropyToMnemonic, mnemonicToEntropy, mnemonicToSeed } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import type { Identifier } from "./identifier";
import { bytesToHex, isValidSecretKey, keyPair, randomBytes, type Hex, type KeyPair, type Secp } from "./secp";

const SALT = utf8ToBytes("vextr/v1");
const ROOT_LENGTH = 16;

export function newRoot(): Uint8Array {
  return randomBytes(ROOT_LENGTH);
}

export function rootToPhrase(root: Uint8Array): string {
  return entropyToMnemonic(root, wordlist);
}

/** Accepts any spacing and letter case. Null unless it is a valid 12-word phrase. */
export function phraseToRoot(phrase: string): Uint8Array | null {
  try {
    const root = mnemonicToEntropy(phrase.trim().toLowerCase().split(/\s+/).join(" "), wordlist);
    return root.length === ROOT_LENGTH ? root : null;
  } catch {
    return null;
  }
}

/** Ids of epochs, offers and generations: 16 random bytes. */
export function newId(): Hex {
  return bytesToHex(randomBytes(16));
}

/** `bytes(label)` of the spec. `secret` is the account root or the secret of a circle. */
export function deriveBytes(secret: Uint8Array, label: string): Uint8Array {
  return hkdf(sha256, secret, SALT, utf8ToBytes(label), 32);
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

export const evoluOwnerBytes = (root: Uint8Array) => deriveBytes(root, "evolu");

/** NIP-06, account 0. Runs PBKDF2 and BIP-32 in JavaScript, so call it once and keep the result. */
export async function nostrKeyFromRoot(secp: Secp, root: Uint8Array): Promise<KeyPair> {
  const seed = await mnemonicToSeed(rootToPhrase(root));
  const { privateKey } = HDKey.fromMasterSeed(seed).derive("m/44'/1237'/0'/0/0");
  if (!privateKey) throw new Error("BIP-32 returned no private key");
  return keyPair(secp, privateKey);
}

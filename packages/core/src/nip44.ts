import { chacha20 } from "@noble/ciphers/chacha.js";
import { equalBytes } from "@noble/ciphers/utils.js";
import { expand, extract } from "@noble/hashes/hkdf.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { base64 } from "@scure/base";
import { createCache } from "./cache";
import { check, Invalid, parsed } from "./parse";
import { hexToBytes, publicKeys, randomBytes, type Hex, type KeyPair, type Secp } from "./secp";

const VERSION = 2;
const EXTENDED_LENGTH = 65_536;
const MAX_PAYLOAD = 262_144;
const SALT = utf8ToBytes("nip44-v2");

const conversationKeys = createCache<Uint8Array>(1000);

/** One ECDH. Use it directly for one-time keys, which are not worth caching. */
export function freshConversationKey(secp: Secp, sk: Uint8Array, peer: Hex): Uint8Array {
  let shared: Uint8Array;
  try {
    shared = secp.sharedX(sk, hexToBytes(peer));
  } catch {
    throw new Invalid("public key");
  }
  return extract(sha256, shared, SALT);
}

/** Cached per pair of keys, because ECDH is nearly the whole cost of NIP-44. */
export function conversationKey(secp: Secp, own: KeyPair, peer: Hex): Uint8Array {
  return conversationKeys.get(secp, `${own.pk}:${peer}`, () => freshConversationKey(secp, own.sk, peer));
}

/** Call on logout: the caches hold secrets. */
export function forgetKeys(secp: Secp): void {
  conversationKeys.forget(secp);
  publicKeys.forget(secp);
}

/** Throws `Invalid` for an empty text. */
export function nip44Encrypt(plaintext: string, key: Uint8Array, nonce = randomBytes(32)): string {
  const { chachaKey, chachaNonce, hmacKey } = messageKeys(key, nonce);
  const ciphertext = chacha20(chachaKey, chachaNonce, pad(utf8ToBytes(plaintext)));
  const mac = hmac(sha256, hmacKey, concatBytes(nonce, ciphertext));
  return base64.encode(concatBytes(Uint8Array.of(VERSION), nonce, ciphertext, mac));
}

function readPayload(payload: string): Uint8Array {
  check(payload.length >= 132 && payload.length <= MAX_PAYLOAD, "payload size");
  const data = decodeBase64(payload);
  check(data.length >= 99 && data[0] === VERSION, "payload version");
  return data;
}

/** Says nothing about the key, only that a signer is worth asking. */
export const isNip44Payload = (text: string): boolean => parsed(() => readPayload(text)) !== null;

/** Throws `Invalid` for anything that was not encrypted with this key. */
export function nip44Decrypt(payload: string, key: Uint8Array): string {
  const data = readPayload(payload);
  const nonce = data.subarray(1, 33);
  const ciphertext = data.subarray(33, -32);
  const { chachaKey, chachaNonce, hmacKey } = messageKeys(key, nonce);
  const mac = hmac(sha256, hmacKey, concatBytes(nonce, ciphertext));
  check(equalBytes(mac, data.subarray(-32)), "payload mac");
  return decodeUtf8(unpad(chacha20(chachaKey, chachaNonce, ciphertext)));
}

function messageKeys(key: Uint8Array, nonce: Uint8Array) {
  const keys = expand(sha256, key, nonce, 76);
  return { chachaKey: keys.subarray(0, 32), chachaNonce: keys.subarray(32, 44), hmacKey: keys.subarray(44) };
}

export function paddedLength(length: number): number {
  if (length <= 32) return 32;
  const nextPower = 2 ** (Math.floor(Math.log2(length - 1)) + 1);
  const chunk = nextPower <= 256 ? 32 : nextPower / 8;
  return chunk * (Math.floor((length - 1) / chunk) + 1);
}

function pad(text: Uint8Array): Uint8Array {
  check(text.length > 0, "empty plaintext");
  const extended = text.length >= EXTENDED_LENGTH;
  const prefix = extended ? 6 : 2;
  const padded = new Uint8Array(prefix + paddedLength(text.length));
  const view = new DataView(padded.buffer);
  if (extended) view.setUint32(2, text.length);
  else view.setUint16(0, text.length);
  padded.set(text, prefix);
  return padded;
}

function unpad(padded: Uint8Array): Uint8Array {
  const view = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
  const short = view.getUint16(0);
  const length = short || view.getUint32(2);
  const prefix = short ? 2 : 6;
  check(short > 0 || length >= EXTENDED_LENGTH, "padding");
  check(padded.length === prefix + paddedLength(length), "padding");
  return padded.subarray(prefix, prefix + length);
}

function decodeBase64(text: string): Uint8Array {
  try {
    return base64.decode(text);
  } catch {
    throw new Invalid("base64");
  }
}

function decodeUtf8(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Invalid("utf-8");
  }
}

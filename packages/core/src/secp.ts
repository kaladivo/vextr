import { schnorr, secp256k1 } from "@noble/curves/secp256k1.js";
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { createCache } from "./cache";

/** The only door to secp256k1. Phones plug in a native module, everything else uses `nobleSecp`. Public keys are 32-byte x-only. */
export type Secp = {
  publicKey(sk: Uint8Array): Uint8Array;
  sign(hash: Uint8Array, sk: Uint8Array): Uint8Array;
  verify(sig: Uint8Array, hash: Uint8Array, pk: Uint8Array): boolean;
  /** Unhashed x coordinate of the ECDH point. Throws when `pk` is not on the curve. */
  sharedX(sk: Uint8Array, pk: Uint8Array): Uint8Array;
};

/** Lowercase hex. */
export type Hex = string;

export type KeyPair = { readonly sk: Uint8Array; readonly pk: Hex };

const EVEN_Y = Uint8Array.of(2);

export const nobleSecp: Secp = {
  publicKey: (sk) => schnorr.getPublicKey(sk),
  sign: (hash, sk) => schnorr.sign(hash, sk),
  verify: (sig, hash, pk) => schnorr.verify(sig, hash, pk),
  sharedX: (sk, pk) => secp256k1.getSharedSecret(sk, concatBytes(EVEN_Y, pk)).slice(1, 33),
};

export function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

/** For noise and shuffling. The bias of the remainder does not matter there. */
export function randomBelow(limit: number): number {
  return new DataView(randomBytes(4).buffer).getUint32(0) % limit;
}

export function isValidSecretKey(sk: Uint8Array): boolean {
  return secp256k1.utils.isValidSecretKey(sk);
}

/** Enough for every circle and offer an account follows, so the app can compute its lists again after each change. */
export const publicKeys = createCache<Hex>(10_000);

export function keyPair(secp: Secp, sk: Uint8Array): KeyPair {
  return { sk, pk: publicKeys.get(secp, bytesToHex(sk), () => bytesToHex(secp.publicKey(sk))) };
}

/** A one-time key, which is not worth caching. */
export function randomKeyPair(secp: Secp): KeyPair {
  let sk = randomBytes(32);
  while (!isValidSecretKey(sk)) sk = randomBytes(32);
  return { sk, pk: bytesToHex(secp.publicKey(sk)) };
}

export { bytesToHex, hexToBytes };

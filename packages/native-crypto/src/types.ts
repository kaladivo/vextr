import type { Ristretto } from "@vextr/service-client/wire";

/**
 * Keys and shared x coordinates are 32 bytes, signatures 64. Any other length throws,
 * and so does a key that is not on the curve, except in `verify`, which returns false.
 */
export type Secp = {
  /** The x-only public key. */
  publicKey(sk: Uint8Array): Uint8Array;
  /** BIP-340 with fresh randomness, so two signatures of one hash differ. */
  sign(hash: Uint8Array, sk: Uint8Array): Uint8Array;
  verify(sig: Uint8Array, hash: Uint8Array, pk: Uint8Array): boolean;
  /** The unhashed x coordinate of ECDH with an x-only key, the input NIP-44 derives its conversation key from. */
  sharedX(sk: Uint8Array, pk: Uint8Array): Uint8Array;
};

export type NativeCrypto = {
  secp: Secp;
  ristretto: Ristretto;
  /** AES-256-GCM. The nonce is 12 bytes and must never repeat under one key. The 16-byte tag ends the result. */
  aesGcmEncrypt(
    plaintext: Uint8Array,
    key: Uint8Array,
    nonce: Uint8Array,
  ): Promise<Uint8Array>;
  /** Rejects when the key or nonce is wrong or the data was changed. */
  aesGcmDecrypt(
    ciphertext: Uint8Array,
    key: Uint8Array,
    nonce: Uint8Array,
  ): Promise<Uint8Array>;
  sha256(data: Uint8Array): Promise<Uint8Array>;
};

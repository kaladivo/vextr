import type { NativeCrypto } from "./types";

const assertBytes = (bytes: Uint8Array, name: string) => {
  if (!(bytes instanceof Uint8Array))
    throw new TypeError(`${name} must be a Uint8Array`);
};

const assertLength = (bytes: Uint8Array, length: number, name: string) => {
  assertBytes(bytes, name);
  if (bytes.length !== length)
    throw new RangeError(`${name} must be ${length} bytes`);
};

/** Gives every platform the same errors. Expo on Android would otherwise pass any typed array on as bytes. */
export const withInputChecks = ({
  secp,
  aesGcmEncrypt,
  aesGcmDecrypt,
  sha256,
}: NativeCrypto): NativeCrypto => ({
  secp: {
    publicKey(sk) {
      assertLength(sk, 32, "secret key");
      return secp.publicKey(sk);
    },
    sign(hash, sk) {
      assertLength(hash, 32, "hash");
      assertLength(sk, 32, "secret key");
      return secp.sign(hash, sk);
    },
    verify(sig, hash, pk) {
      assertLength(sig, 64, "signature");
      assertLength(hash, 32, "hash");
      assertLength(pk, 32, "public key");
      return secp.verify(sig, hash, pk);
    },
    sharedX(sk, pk) {
      assertLength(sk, 32, "secret key");
      assertLength(pk, 32, "public key");
      return secp.sharedX(sk, pk);
    },
  },
  async aesGcmEncrypt(plaintext, key, nonce) {
    assertBytes(plaintext, "plaintext");
    assertLength(key, 32, "key");
    assertLength(nonce, 12, "nonce");
    return aesGcmEncrypt(plaintext, key, nonce);
  },
  async aesGcmDecrypt(ciphertext, key, nonce) {
    assertBytes(ciphertext, "ciphertext");
    assertLength(key, 32, "key");
    assertLength(nonce, 12, "nonce");
    return aesGcmDecrypt(ciphertext, key, nonce);
  },
  async sha256(data) {
    assertBytes(data, "data");
    return sha256(data);
  },
});

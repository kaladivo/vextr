import { gcm } from "@noble/ciphers/aes.js";
import { schnorr, secp256k1 } from "@noble/curves/secp256k1.js";
import { sha256 as nobleSha256 } from "@noble/hashes/sha2.js";
import { createNobleRistretto, createPacer } from "@vextr/service-client/wire";
import { withInputChecks } from "./withInputChecks";

export const { secp, ristretto, aesGcmEncrypt, aesGcmDecrypt, sha256 } = withInputChecks({
  secp: {
    publicKey: schnorr.getPublicKey,
    sign: (hash, sk) => schnorr.sign(hash, sk),
    verify: schnorr.verify,
    sharedX(sk, pk) {
      // An x-only key stands for the point with even y, which the 02 prefix selects.
      const compressed = new Uint8Array(33);
      compressed[0] = 2;
      compressed.set(pk, 1);
      return secp256k1.getSharedSecret(sk, compressed).slice(1);
    },
  },
  ristretto: createNobleRistretto(createPacer()),
  aesGcmEncrypt: async (plaintext, key, nonce) =>
    gcm(key, nonce).encrypt(plaintext),
  aesGcmDecrypt: async (ciphertext, key, nonce) =>
    gcm(key, nonce).decrypt(ciphertext),
  sha256: async (data) => nobleSha256(data),
});

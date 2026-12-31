import { invert, pow } from "@noble/curves/abstract/modular.js";
import { bytesToNumberBE, numberToBytesBE } from "@noble/curves/utils.js";
import { sha384 } from "@noble/hashes/sha2.js";
import { concatBytes } from "@noble/hashes/utils.js";

/** The blind signatures of RFC 9474, RSABSSA-SHA384-PSSZERO-Deterministic, with the exponent 65537. */
const EXPONENT = 65537n;
const HASH_BYTES = 48;

function mask(seed: Uint8Array, length: number): Uint8Array {
  const blocks = Array.from({ length: Math.ceil(length / HASH_BYTES) }, (_, i) => sha384(concatBytes(seed, numberToBytesBE(i, 4))));
  return concatBytes(...blocks).subarray(0, length);
}

/** EMSA-PSS without a salt. */
function encode(message: Uint8Array, length: number): bigint {
  const hash = sha384(concatBytes(new Uint8Array(8), sha384(message)));
  const padding = numberToBytesBE(1, length - HASH_BYTES - 1);
  const masked = mask(hash, padding.length).map((byte, i) => byte ^ (padding[i] ?? 0));
  masked[0] = (masked[0] ?? 0) & 0x7f;
  return bytesToNumberBE(concatBytes(masked, hash, Uint8Array.of(0xbc)));
}

/** `blinded` is signed by somebody who cannot tell what `message` is. The same `secret` always gives the same one. */
export function blind(message: Uint8Array, modulus: Uint8Array, secret: Uint8Array) {
  const n = bytesToNumberBE(modulus);
  const factor = bytesToNumberBE(secret) % n;
  return {
    blinded: numberToBytesBE((encode(message, modulus.length) * pow(factor, EXPONENT, n)) % n, modulus.length),
    /** Null when the answer is not a signature of the message. */
    unblind(signed: Uint8Array): Uint8Array | null {
      const signature = numberToBytesBE((bytesToNumberBE(signed) * invert(factor, n)) % n, modulus.length);
      return isSigned(message, signature, modulus) ? signature : null;
    },
  };
}

export function isSigned(message: Uint8Array, signature: Uint8Array, modulus: Uint8Array): boolean {
  const [n, value] = [bytesToNumberBE(modulus), bytesToNumberBE(signature)];
  return signature.length === modulus.length && value < n && pow(value, EXPONENT, n) === encode(message, modulus.length);
}

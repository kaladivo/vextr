import type { OPRFKeys } from "@noble/curves/abstract/oprf.js";
import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import type { OprfKeyName } from "@vextr/service-client/wire";

/** The prefix is older than the split into services. Another one would replace the keys of running servers. */
export const deriveKey = (seed: Uint8Array, label: string): Uint8Array =>
  hkdf(sha256, seed, undefined, utf8ToBytes(`vextr-node/v1/${label}`), 32);

/** Signs attestations, and is the identity that clients pin. */
export const deriveIdentity = (seed: Uint8Array): Uint8Array => deriveKey(seed, "nostr-signing");

export type OprfKeys = ReadonlyMap<OprfKeyName, OPRFKeys>;

export const deriveOprfKeys = (seed: Uint8Array, names: OprfKeyName[]): OprfKeys =>
  new Map(
    names.map((name) => [
      name,
      ristretto255_oprf.voprf.deriveKeyPair(deriveKey(seed, `voprf/${name}`), utf8ToBytes(name)),
    ]),
  );

export const keyedHash = (key: Uint8Array, text: string): string =>
  bytesToHex(hmac(sha256, key, utf8ToBytes(text)));

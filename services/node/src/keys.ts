import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import type { OPRFKeys } from "@noble/curves/abstract/oprf.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { SCHEMES } from "./shared/identifiers";
import type { OprfKeyName } from "./shared/protocol";

export interface Keys {
  nostr: Uint8Array;
  session: Uint8Array;
  challenge: Uint8Array;
  phoneCounter: Uint8Array;
  ipCounter: Uint8Array;
  blobOwner: Uint8Array;
}

const derive = (seed: Uint8Array, label: string): Uint8Array =>
  hkdf(sha256, seed, undefined, utf8ToBytes(`vextr-node/v1/${label}`), 32);

export const deriveKeys = (seed: Uint8Array): Keys => ({
  nostr: derive(seed, "nostr-signing"),
  session: derive(seed, "session-encryption"),
  challenge: derive(seed, "challenge-mac"),
  phoneCounter: derive(seed, "phone-counter"),
  ipCounter: derive(seed, "ip-counter"),
  blobOwner: derive(seed, "blob-owner"),
});

export type OprfKeys = Map<OprfKeyName, OPRFKeys>;

export function deriveOprfKeys(seed: Uint8Array, attests: boolean): OprfKeys {
  const names: OprfKeyName[] = ["tel/circle/1"];
  if (attests) names.push(...SCHEMES.map((scheme): OprfKeyName => `${scheme}/discovery/1`));
  return new Map(
    names.map((name) => [
      name,
      ristretto255_oprf.voprf.deriveKeyPair(derive(seed, `voprf/${name}`), utf8ToBytes(name)),
    ]),
  );
}

export const keyedHash = (key: Uint8Array, text: string): string =>
  bytesToHex(hmac(sha256, key, utf8ToBytes(text)));

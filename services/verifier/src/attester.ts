import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import {
  ATTESTATION_LIFETIME,
  MAX_VERIFIED_AGE,
  startOfDay,
  type Attestation,
  type Clock,
  type OprfKeys,
} from "@vextr/server-kit";
import {
  discoveryHash,
  KIND_ATTESTATION,
  signEvent,
  type NostrEvent,
  type Scheme,
} from "@vextr/service-client/wire";

export interface Identifier {
  /** Canonical, with its scheme in front. */
  identifier: string;
  scheme: Scheme;
}

export class Attester {
  constructor(
    private readonly domain: string,
    private readonly secretKey: Uint8Array,
    private readonly oprfKeys: OprfKeys,
    private readonly clock: Clock,
  ) {}

  /** Whole days, or the SMS provider could tell by the times which number belongs to which key. */
  attest({ pubkey, hash, scheme, verifiedAt }: Omit<Attestation, "domain">): NostrEvent {
    const issuedAt = Math.max(startOfDay(this.clock()), verifiedAt);
    const expiration = Math.min(issuedAt + ATTESTATION_LIFETIME, verifiedAt + MAX_VERIFIED_AGE);
    return signEvent(
      {
        kind: KIND_ATTESTATION,
        created_at: issuedAt,
        tags: [
          ["p", pubkey],
          ["hash", hash],
          ["domain", this.domain],
          ["scheme", scheme],
          ["verified_at", String(verifiedAt)],
          ["expiration", String(expiration)],
        ],
        content: "",
      },
      this.secretKey,
    );
  }

  /** The hash a client gets for the same identifier by evaluating it blindly. */
  hash({ identifier, scheme }: Identifier): string {
    const keys = this.oprfKeys.get(`${scheme}/discovery/1`);
    if (!keys) throw new Error("no discovery key");
    const { oprf, voprf } = ristretto255_oprf;
    const input = utf8ToBytes(identifier);
    const { blind, blinded } = voprf.blind(input);
    const evaluated = oprf.blindEvaluate(keys.secretKey, blinded);
    return discoveryHash(this.domain, oprf.finalize(input, blind, evaluated));
  }
}

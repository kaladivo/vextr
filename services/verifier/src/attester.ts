import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import {
  ATTESTATION_LIFETIME,
  MAX_VERIFIED_AGE,
  type Clock,
  type OprfKeys,
} from "@vextr/server-kit";
import {
  discoveryHash,
  KIND_ATTESTATION,
  schemeOf,
  signEvent,
  type NostrEvent,
} from "@vextr/service-client/wire";

export class Attester {
  constructor(
    private readonly domain: string,
    private readonly secretKey: Uint8Array,
    private readonly oprfKeys: OprfKeys,
    private readonly clock: Clock,
  ) {}

  attest(identifier: string, pubkeys: string[], verifiedAt = this.clock()): NostrEvent[] {
    const now = this.clock();
    const expiration = Math.min(now + ATTESTATION_LIFETIME, verifiedAt + MAX_VERIFIED_AGE);
    const hash = this.hash(identifier);
    const scheme = schemeOf(identifier) ?? "";
    return pubkeys.map((pubkey) =>
      signEvent(
        {
          kind: KIND_ATTESTATION,
          created_at: now,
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
      ),
    );
  }

  /** The hash a client gets for the same identifier by evaluating it blindly. */
  hash(identifier: string): string {
    const keys = this.oprfKeys.get(`${schemeOf(identifier) ?? "tel"}/discovery/1`);
    if (!keys) throw new Error("no discovery key");
    const { oprf, voprf } = ristretto255_oprf;
    const input = utf8ToBytes(identifier);
    const { blind, blinded } = voprf.blind(input);
    const evaluated = oprf.blindEvaluate(keys.secretKey, blinded);
    return discoveryHash(this.domain, oprf.finalize(input, blind, evaluated));
  }
}

import type { Clock } from "../clock";
import { ApiError, invalidRequest } from "../http/errors";
import { isScheme, type Scheme } from "../shared/identifiers";
import {
  hasValidSignature,
  isHexKey,
  isNostrEvent,
  singleTag,
  type NostrEvent,
} from "../shared/nostrEvent";
import { KIND_ATTESTATION } from "../shared/protocol";

export interface Attestation {
  pubkey: string;
  hash: string;
  domain: string;
  scheme: Scheme;
  verifiedAt: number;
}

export class AttestationVerifier {
  constructor(
    /** Domain to pubkey, including ourselves when we attest. */
    private readonly attesters: Map<string, string>,
    private readonly clock: Clock,
  ) {}

  verify(value: unknown): Attestation {
    if (!isNostrEvent(value)) throw invalidRequest("Attestation is not a nostr event");
    if (value.kind !== KIND_ATTESTATION) throw invalid(`must be kind ${KIND_ATTESTATION}`);
    const attestation = parseTags(value);
    if (this.attesters.get(attestation.domain) !== value.pubkey)
      throw invalid("is not from an accepted attester");
    if (attestation.expiration <= this.clock()) throw invalid("has expired");
    if (!hasValidSignature(value)) throw invalid("has a wrong signature");
    return attestation;
  }
}

function parseTags(event: NostrEvent): Attestation & { expiration: number } {
  const pubkey = singleTag(event, "p");
  const hash = singleTag(event, "hash");
  const domain = singleTag(event, "domain");
  const scheme = singleTag(event, "scheme");
  const verifiedAt = timestamp(event, "verified_at");
  const expiration = timestamp(event, "expiration");
  if (!isHexKey(pubkey) || !isHexKey(hash) || !domain || !isScheme(scheme))
    throw invalid("has missing or malformed tags");
  return { pubkey, hash, domain, scheme, verifiedAt, expiration };
}

function timestamp(event: NostrEvent, tag: string): number {
  const text = singleTag(event, tag) ?? "";
  if (!/^\d{1,12}$/.test(text)) throw invalid(`has no valid ${tag} tag`);
  return Number(text);
}

const invalid = (problem: string): ApiError =>
  new ApiError(403, "invalid_attestation", `Attestation ${problem}`);

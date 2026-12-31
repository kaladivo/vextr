import {
  hasValidSignature,
  isHexKey,
  isNostrEvent,
  isScheme,
  KIND_ATTESTATION,
  singleTag,
  type NostrEvent,
  type Scheme,
} from "@vextr/service-client/wire";
import { HOUR, YEAR, type Clock } from "../clock";
import { ApiError, invalidRequest } from "../http/errors";

export const ATTESTATION_LIFETIME = YEAR;
/** Renewals stop then, and the person has to verify again. */
export const MAX_VERIFIED_AGE = 2 * YEAR;
/** Clocks of two servers may differ by this much. */
const CLOCK_SKEW = HOUR;

export interface Attestation {
  pubkey: string;
  hash: string;
  /** Of the verifier that signed it. */
  domain: string;
  scheme: Scheme;
  verifiedAt: number;
}

export class AttestationVerifier {
  constructor(
    /** Domain to pubkey. */
    private readonly verifiers: ReadonlyMap<string, string>,
    private readonly clock: Clock,
  ) {}

  verify(value: unknown): Attestation {
    if (!isNostrEvent(value)) throw invalidRequest("Attestation is not a nostr event");
    if (value.kind !== KIND_ATTESTATION) throw invalid(`must be kind ${KIND_ATTESTATION}`);
    const attestation = parseTags(value);
    if (this.verifiers.get(attestation.domain) !== value.pubkey)
      throw invalid("is not from an accepted verifier");
    const now = this.clock();
    const { verifiedAt, expiration } = attestation;
    if (expiration <= now) throw invalid("has expired");
    if (
      verifiedAt > now + CLOCK_SKEW ||
      verifiedAt + MAX_VERIFIED_AGE <= now ||
      expiration > now + ATTESTATION_LIFETIME + CLOCK_SKEW
    )
      throw invalid("has impossible dates");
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

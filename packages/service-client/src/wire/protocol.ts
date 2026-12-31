import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import type { Scheme } from "./identifiers";
import type { NostrEvent } from "./nostrEvent";

export const PROTOCOL_VERSION = 2;
export const KIND_ATTESTATION = 1599;
export const KIND_CHALLENGE = 22299;
export const KIND_BLOSSOM_AUTH = 24242;

export const MAX_KEYS = 5;
export const MAX_BATCH = 100;
export const OPRF_SUITE = "ristretto255-SHA512";
export const BLOB_TYPE = "application/octet-stream";

export const PURPOSES = ["discovery", "circle"] as const;
export type Purpose = (typeof PURPOSES)[number];
export type OprfKeyName = `${Scheme}/${Purpose}/${number}`;

export interface RecommendedRelays {
  /** First contact between friends. */
  discovery: string[];
  /** Offers posted to contact circles. */
  offers: string[];
}

/** The same for verifiers and directories. A directory does not attest and has only a circle key. */
export interface DirectoryDocument {
  version: number;
  domain: string;
  pubkey: string;
  api: string;
  attests: boolean;
  accepts: { domain: string; pubkey: string }[];
  /** Schemes this server can verify. Empty when it does not attest. */
  identifiers: Scheme[];
  sms_countries: string[];
  /** `keys` maps a key name to its base64 public key. */
  oprf: { suite: string; mode: "voprf"; keys: Record<string, string> };
  lifetime: number;
  max_verified_age: number;
  max_keys: number;
  max_batch: number;
  relays: RecommendedRelays;
}

/** Seconds. */
export const CHALLENGE_LIFETIME = 5 * 60;

export interface ChallengeResponse {
  challenge: string;
  /** `CHALLENGE_LIFETIME` after the time of the server. */
  expires_at: number;
}

export interface SessionResponse {
  session: string;
  expires_at: number;
}

export interface AttestationsResponse {
  attestations: NostrEvent[];
}

/** What the `payload` tag of an `/evaluate` authorization covers. */
export interface EvaluatePayload {
  scheme: Scheme;
  purposes: Purpose[];
  /** Base64 group elements. */
  blinded: string[];
}

export interface EvaluateResponse {
  results: Partial<Record<Purpose, { key: OprfKeyName; evaluated: string[]; proof: string }>>;
  remaining: number;
}

export type ErrorCode =
  | "unsupported_identifier"
  | "invalid_identifier"
  | "invalid_challenge"
  | "invalid_signature"
  | "too_many_keys"
  | "invalid_code"
  | "too_many_attempts"
  | "session_expired"
  | "renewal_refused"
  | "rate_limited"
  | "quota_exceeded"
  | "country_not_supported"
  | "sms_unavailable"
  | "sms_daily_limit"
  | "verifier_daily_limit"
  | "invalid_attestation"
  | "invalid_request"
  | "not_found"
  | "method_not_allowed"
  | "internal_error"
  // Media only
  | "unauthorized"
  | "forbidden"
  | "hash_mismatch"
  | "length_required"
  | "too_large"
  | "insufficient_storage"
  | "unsupported_type";

export interface ErrorBody {
  error: ErrorCode;
  message: string;
  /** Only with `quota_exceeded`: lookups still available. */
  remaining?: number;
}

export interface BlobDescriptor {
  url: string;
  sha256: string;
  size: number;
  type: string;
  uploaded: number;
}

/** Canonical JSON as in RFC 8785: keys sorted, no whitespace. */
export const evaluatePayloadHash = ({ scheme, purposes, blinded }: EvaluatePayload): string =>
  bytesToHex(sha256(utf8ToBytes(JSON.stringify({ blinded, purposes, scheme }))));

export const discoveryHash = (domain: string, oprfOutput: Uint8Array): string =>
  bytesToHex(sha256(concatBytes(utf8ToBytes(`featherbook/v2\n${domain}\n`), oprfOutput)));

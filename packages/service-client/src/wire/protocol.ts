import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import type { Scheme } from "./identifiers";
import type { NostrEvent } from "./nostrEvent";

export const PROTOCOL_VERSION = 3;
export const KIND_ATTESTATION = 1599;
export const KIND_BLOSSOM_AUTH = 24242;
/** NIP-98. */
export const KIND_HTTP_AUTH = 27235;

export const MAX_BATCH = 100;
export const OPRF_SUITE = "ristretto255-SHA512";
export const BLOB_TYPE = "application/octet-stream";

/** A verifier holds the first two, a directory the last one. So the scheme alone says which key is meant. */
export type OprfKeyName = "tel/discovery/1" | "nostr/discovery/1" | "tel/circle/1";

/** What the operator of a directory suggests. */
export interface RecommendedRelays {
  /** First contact between friends. */
  discovery: string[];
  /** Offers posted to contact circles. */
  offers: string[];
}

/** Modulus by month such as `2027-01`, base64. RSA with 2048 bits and the exponent 65537. */
export type PassKeys = Readonly<Record<string, string>>;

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
  max_batch: number;
  /** Only from a verifier: who signed the report passes of this month and the two before. */
  pass_keys?: PassKeys;
  /** Only from a directory. Show them once when somebody adds it by hand, then never read them again. */
  relays?: RecommendedRelays;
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

export interface AttestationResponse {
  attestation: NostrEvent;
}

export interface Batch {
  scheme: Scheme;
  /** Base64 group elements. */
  blinded: string[];
}

export interface EvaluateResponse {
  /** Base64 group elements. */
  evaluated: string[];
  proof: string;
  remaining: number;
}

export interface PassResponse {
  /** 256 bytes, base64. */
  signed: string;
}

/** Something for `key` arrived, so post `letter` to `url`. Without a letter this ends. */
export interface Wake {
  url: string;
  /** Base64. The phone or the page sealed it for itself, see `sealLetter`. An `expo:` address has a name instead. */
  letter: string | null;
  /** Also post it right now, to see whether it arrives. */
  now?: boolean;
}

export interface VapidResponse {
  /** Base64url, as `applicationServerKey` of a browser takes it. */
  public_key: string;
}

export type ErrorCode =
  | "unsupported_identifier"
  | "invalid_identifier"
  | "unauthorized"
  | "wrong_clock"
  | "invalid_challenge"
  | "invalid_code"
  | "too_many_attempts"
  | "session_expired"
  | "rate_limited"
  | "too_many_codes"
  | "quota_exceeded"
  | "country_not_supported"
  | "sms_unavailable"
  | "sms_daily_limit"
  | "verifier_daily_limit"
  | "invalid_attestation"
  | "invalid_request"
  | "not_found"
  | "method_not_allowed"
  | "too_large"
  | "too_slow"
  | "internal_error"
  // Media and push
  | "insufficient_storage"
  // Media only
  | "forbidden"
  | "hash_mismatch"
  | "length_required"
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

export const discoveryHash = (domain: string, oprfOutput: Uint8Array): string =>
  bytesToHex(sha256(concatBytes(utf8ToBytes(`featherbook/v2\n${domain}\n`), oprfOutput)));

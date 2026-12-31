import { sha256 } from "@noble/hashes/sha2.js";
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { parseEvent, tagValue, verifyEvent, type NostrEvent } from "./event";
import { KIND } from "./kinds";
import { parsed, readHex, readIntText, readOneOf, readText } from "./parse";
import { bytesToHex, type Hex, type Secp } from "./secp";
import { readExpiration } from "./tags";
import { DAY, HOUR } from "./time";

/** A verifier the user trusts, with its pinned nostr key. */
export type Attester = { readonly domain: string; readonly pubkey: Hex };

export type Attestation = {
  /** The attested key. */
  readonly pubkey: Hex;
  /** The discovery hash of the identifier. */
  readonly hash: Hex;
  readonly scheme: "tel" | "nostr";
  readonly domain: string;
  /** When the person last proved control of the identifier. Renewing does not change it. */
  readonly verifiedAt: number;
  readonly issuedAt: number;
  readonly expiresAt: number;
  readonly event: NostrEvent;
};

/** After it nothing is renewed any more, and the person has to prove control again. */
export const MAX_VERIFIED_AGE = 2 * 365 * DAY;
const CLOCK_SKEW = HOUR;

/** `output` is the unblinded result of the verifier's discovery key. */
export function discoveryHash(domain: string, output: Uint8Array): Hex {
  return bytesToHex(sha256(concatBytes(utf8ToBytes(`featherbook/v2\n${domain}\n`), output)));
}

/** Null unless a trusted verifier signed it and it is valid now. The caller still compares `pubkey` and `hash`. */
export function parseAttestation(
  secp: Secp,
  value: unknown,
  trusted: readonly Attester[],
  now: number,
): Attestation | null {
  const event = parseEvent(value);
  if (event?.kind !== KIND.attestation) return null;
  const attestation = parsed((): Attestation => {
    const time = (name: string) => readIntText(tagValue(event, name), name);
    return {
      pubkey: readHex(tagValue(event, "p"), "p"),
      hash: readHex(tagValue(event, "hash"), "hash"),
      scheme: readOneOf(tagValue(event, "scheme"), "scheme", ["tel", "nostr"]),
      domain: readText(tagValue(event, "domain"), "domain", 253),
      verifiedAt: time("verified_at"),
      issuedAt: event.created_at,
      expiresAt: readExpiration(event) ?? 0,
      event,
    };
  });
  if (!attestation) return null;
  const { verifiedAt, issuedAt, expiresAt, domain } = attestation;
  const fresh =
    verifiedAt <= issuedAt && issuedAt <= now + CLOCK_SKEW && expiresAt > now && now - verifiedAt <= MAX_VERIFIED_AGE;
  const known = trusted.some((attester) => attester.domain === domain && attester.pubkey === event.pubkey);
  return fresh && known && verifyEvent(secp, event) ? attestation : null;
}

/** Sorts the winner first: the last real verification wins, however often an older one was renewed. */
export function compareAttestations(a: Attestation, b: Attestation): number {
  return b.verifiedAt - a.verifiedAt || b.issuedAt - a.issuedAt;
}

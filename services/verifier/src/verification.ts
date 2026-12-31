import type { Database } from "bun:sqlite";
import {
  ApiError,
  DAY,
  invalidRequest,
  rateLimited,
  startOfDay,
  unauthorized,
  type AttestationVerifier,
  type Clock,
  type Identifiers,
  type IpHasher,
  type RateLimits,
  type Signature,
} from "@vextr/server-kit";
import {
  isHexKey,
  schemeOf,
  valueOf,
  type AttestationResponse,
  type SessionResponse,
} from "@vextr/service-client/wire";
import type { Attester, Identifier } from "./attester";
import type { VerifierConfig } from "./config";
import type { PhoneCodes } from "./phoneCodes";
import type { Sessions } from "./sessions";

type Body = Record<string, unknown>;

export interface VerificationParts {
  config: VerifierConfig;
  sessions: Sessions;
  attester: Attester;
  attestations: AttestationVerifier;
  identifiers: Identifiers;
  phoneCodes: PhoneCodes | undefined;
  rateLimits: RateLimits;
  ipHasher: IpHasher;
  db: Database;
  clock: Clock;
}

/** `/verify`, `/confirm` and `/renew`: everything that ends in an attestation. */
export class Verification {
  /** By session and code, until the session ends. Only in memory, for apps that lost the answer on the way. */
  private readonly confirmed = new Map<string, { answer: AttestationResponse; expiresAt: number }>();

  constructor(private readonly parts: VerificationParts) {}

  /** The key to attest signs for a phone number. For an npub the npub itself signs. */
  async verify(
    body: Body,
    signature: Signature,
    ip: string,
  ): Promise<SessionResponse | AttestationResponse> {
    const { identifier, scheme } = parseIdentifier(body.identifier);
    const { key } = body;
    if (!isHexKey(key)) throw invalidRequest("key must be 64 lowercase hex characters");
    if (signature.pubkey !== (scheme === "nostr" ? valueOf(identifier) : key))
      throw unauthorized("must be signed by the npub, or by the key for a phone number");

    if (scheme === "nostr")
      return this.attest({ identifier, scheme }, key, () => this.countNewNpub(ip));
    const smsReference = await this.requirePhoneCodes().send(valueOf(identifier), ip);
    return this.parts.sessions.create({ identifier, pubkey: key, smsReference });
  }

  async confirm(body: Body): Promise<AttestationResponse> {
    const { session: token, code } = body;
    if (typeof token !== "string") throw invalidRequest("session must be a string");
    const wrongCode = new ApiError(400, "invalid_code", "Wrong code");
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw wrongCode;

    const now = this.parts.clock();
    for (const [key, { expiresAt }] of this.confirmed) if (expiresAt <= now) this.confirmed.delete(key);
    const known = this.confirmed.get(`${token} ${code}`);
    if (known) return known.answer;

    const session = this.parts.sessions.attempt(token);
    if (!(await this.requirePhoneCodes().check(session.smsReference, code))) throw wrongCode;
    this.parts.sessions.finish(session);
    const answer = this.attest({ identifier: session.identifier, scheme: "tel" }, session.pubkey);
    this.confirmed.set(`${token} ${code}`, { answer, expiresAt: session.expiresAt });
    return answer;
  }

  renew(body: Body, signature: Signature): AttestationResponse {
    const { attestations, attester, identifiers } = this.parts;
    const attestation = attestations.verify(body.attestation);
    if (signature.pubkey !== attestation.pubkey) throw unauthorized("is not from the attested key");
    if (attester.hash(parseIdentifier(body.identifier)) !== attestation.hash)
      throw new ApiError(403, "invalid_attestation", "Attestation is for another identifier");
    identifiers.admit(identifiers.idOf(attestation), attestation.verifiedAt);
    return { attestation: attester.attest(attestation) };
  }

  /** The identifier was verified just now. */
  private attest(identifier: Identifier, pubkey: string, ifNew = () => {}): AttestationResponse {
    const { config, attester, identifiers, db, clock } = this.parts;
    const { scheme } = identifier;
    const hash = attester.hash(identifier);
    const id = identifiers.idOf({ domain: config.domain, hash });
    // A second more than the last time, so that of two verifications on one day the later one wins.
    const verifiedAt = Math.max(startOfDay(clock()), (identifiers.lastVerified(id) ?? 0) + 1);
    db.transaction(() => {
      if (identifiers.admit(id, verifiedAt)) ifNew();
    })();
    return { attestation: attester.attest({ pubkey, hash, scheme, verifiedAt }) };
  }

  private countNewNpub(ip: string): void {
    const { config, rateLimits, ipHasher } = this.parts;
    const exceeded = rateLimits.take([
      { key: `npub:${ipHasher.hash(ip)}`, max: config.npubsPerIpDay, window: DAY },
    ]);
    if (exceeded) throw rateLimited("Too many new npubs", exceeded.retryAfter);
  }

  private requirePhoneCodes(): PhoneCodes {
    if (!this.parts.phoneCodes)
      throw new ApiError(400, "unsupported_identifier", "Phone numbers are not verified here");
    return this.parts.phoneCodes;
  }
}

function parseIdentifier(value: unknown): Identifier {
  if (typeof value !== "string") throw invalidRequest("identifier must be a string");
  const scheme = schemeOf(value);
  if (scheme) return { identifier: value, scheme };
  throw /^(tel|nostr):/.test(value)
    ? new ApiError(400, "invalid_identifier", "Identifier is not in its canonical form")
    : new ApiError(400, "unsupported_identifier", "Use a tel: or nostr: identifier");
}

import {
  ApiError,
  challengeOf,
  checkChallengeEvent,
  invalidRequest,
  MAX_VERIFIED_AGE,
  type AttestationVerifier,
  type Challenges,
  type Clock,
} from "@vextr/server-kit";
import {
  MAX_KEYS,
  schemeOf,
  singleTag,
  tagValues,
  valueOf,
  type AttestationsResponse,
  type NostrEvent,
  type Scheme,
  type SessionResponse,
} from "@vextr/service-client/wire";
import type { Attester } from "./attester";
import type { PhoneCodes } from "./phoneCodes";
import type { Sessions } from "./sessions";

type Body = Record<string, unknown>;

/** `/verify`, `/confirm` and `/renew`: everything that ends in an attestation. */
export class Verification {
  /** By session and code, until the session ends. Only in memory, for apps that lost the answer on the way. */
  private readonly confirmed = new Map<string, { answer: AttestationsResponse; expiresAt: number }>();

  constructor(
    private readonly domain: string,
    private readonly challenges: Challenges,
    private readonly sessions: Sessions,
    private readonly attester: Attester,
    private readonly attestations: AttestationVerifier,
    private readonly phoneCodes: PhoneCodes | undefined,
    private readonly clock: Clock,
  ) {}

  async verify(body: Body, ip: string): Promise<SessionResponse | AttestationsResponse> {
    const { identifier, scheme } = parseIdentifier(body.identifier);
    const phoneCodes = scheme === "tel" ? this.requirePhoneCodes() : undefined;
    const events = this.checkSigners(body.challenges, identifier);
    const pubkeys = phoneCodes ? signersOf(events) : keysNamedByOwner(events, identifier);
    this.challenges.consume(challengeOf(events[0]));

    if (!phoneCodes) return { attestations: this.attester.attest(identifier, pubkeys) };
    const smsReference = await phoneCodes.send(valueOf(identifier), ip);
    return this.sessions.create({ identifier, pubkeys, smsReference });
  }

  async confirm(body: Body): Promise<AttestationsResponse> {
    const { session: token, code } = body;
    if (typeof token !== "string") throw invalidRequest("session must be a string");
    const wrongCode = new ApiError(400, "invalid_code", "Wrong code");
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw wrongCode;

    const now = this.clock();
    for (const [key, { expiresAt }] of this.confirmed) if (expiresAt <= now) this.confirmed.delete(key);
    const known = this.confirmed.get(`${token} ${code}`);
    if (known) return known.answer;

    const session = this.sessions.attempt(token);
    if (!(await this.requirePhoneCodes().check(session.smsReference, code))) throw wrongCode;
    this.sessions.finish(session);
    const answer = { attestations: this.attester.attest(session.identifier, session.pubkeys) };
    this.confirmed.set(`${token} ${code}`, { answer, expiresAt: session.expiresAt });
    return answer;
  }

  renew(body: Body): AttestationsResponse {
    const { identifier } = parseIdentifier(body.identifier);
    const attestation = this.attestations.verify(body.attestation);
    const event = this.checkSigner(body.challenge, identifier);
    if (event.pubkey !== attestation.pubkey)
      throw new ApiError(400, "invalid_challenge", "Challenge is not signed by the attested key");
    this.challenges.consume(challengeOf(event));
    if (this.attester.hash(identifier) !== attestation.hash)
      throw new ApiError(403, "invalid_attestation", "Attestation is for another identifier");
    if (this.clock() - attestation.verifiedAt >= MAX_VERIFIED_AGE)
      throw new ApiError(403, "renewal_refused", "Verify the identifier again");
    return {
      attestations: this.attester.attest(identifier, [attestation.pubkey], attestation.verifiedAt),
    };
  }

  private requirePhoneCodes(): PhoneCodes {
    if (!this.phoneCodes)
      throw new ApiError(400, "unsupported_identifier", "Phone numbers are not verified here");
    return this.phoneCodes;
  }

  /** One valid event per key, all answering the same challenge for this identifier. */
  private checkSigners(value: unknown, identifier: string): [NostrEvent, ...NostrEvent[]] {
    if (!Array.isArray(value) || value.length === 0)
      throw invalidRequest("challenges must be a non-empty array");
    if (value.length > MAX_KEYS)
      throw new ApiError(400, "too_many_keys", `At most ${MAX_KEYS} keys at once`);
    const [first, ...rest] = value.map((event) => this.checkSigner(event, identifier));
    if (!first) throw invalidRequest("challenges must be a non-empty array");
    const events: [NostrEvent, ...NostrEvent[]] = [first, ...rest];
    if (new Set(signersOf(events)).size !== events.length)
      throw invalidRequest("Each key must sign exactly once");
    if (rest.some((event) => challengeOf(event) !== challengeOf(first)))
      throw new ApiError(400, "invalid_challenge", "All keys must sign the same challenge");
    return events;
  }

  private checkSigner(value: unknown, identifier: string): NostrEvent {
    const event = checkChallengeEvent(value, this.domain, this.clock());
    if (singleTag(event, "i") !== identifier)
      throw new ApiError(400, "invalid_challenge", "Challenge response names another identifier");
    return event;
  }
}

function parseIdentifier(value: unknown): { identifier: string; scheme: Scheme } {
  if (typeof value !== "string") throw invalidRequest("identifier must be a string");
  const scheme = schemeOf(value);
  if (scheme) return { identifier: value, scheme };
  throw /^(tel|nostr):/.test(value)
    ? new ApiError(400, "invalid_identifier", "Identifier is not in its canonical form")
    : new ApiError(400, "unsupported_identifier", "Use a tel: or nostr: identifier");
}

const signersOf = (events: NostrEvent[]): string[] => events.map((event) => event.pubkey);

/** The npub's owner names the keys, the keys agree by signing. Both are needed. */
function keysNamedByOwner(events: NostrEvent[], identifier: string): string[] {
  const owner = events.find((event) => event.pubkey === valueOf(identifier));
  if (!owner) throw new ApiError(400, "invalid_challenge", "The npub itself must sign, too");
  const named = [...new Set(tagValues(owner, "p"))];
  const signers = signersOf(events);
  const unnamed = signers.some((key) => key !== owner.pubkey && !named.includes(key));
  if (named.length === 0 || unnamed || named.some((key) => !signers.includes(key)))
    throw new ApiError(
      400,
      "invalid_challenge",
      "The npub's p tags must name exactly the keys that signed",
    );
  return named;
}

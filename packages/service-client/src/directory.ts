import { fromBase64 } from "./wire/encoding";
import { hasValidSignature, isNostrEvent, singleTag, type NostrEvent } from "./wire/nostrEvent";
import {
  CHALLENGE_LIFETIME,
  evaluatePayloadHash,
  KIND_ATTESTATION,
  KIND_CHALLENGE,
  OPRF_SUITE,
  PROTOCOL_VERSION,
  type AttestationsResponse,
  type ChallengeResponse,
  type DirectoryDocument,
  type EvaluatePayload,
  type EvaluateResponse,
  type OprfKeyName,
  type SessionResponse,
} from "./wire/protocol";
import { resolveAddress, type ServerAddress } from "./address";
import { expectOk, retryWhenBusy, UntrustedAnswerError } from "./http";
import type { Signer } from "./signer";

export interface DirectoryOptions extends ServerAddress {
  /** Pinned signing key. A directory that shows another one is refused. */
  pubkey: string;
  /** Pinned OPRF public keys by name, base64. Without pinning, the proofs would mean little. */
  oprfKeys: Record<string, string>;
}

/** For a directory the user adds by hand: load it once, then pin its `pubkey` and `oprf.keys`. */
export async function fetchDirectoryDocument(address: ServerAddress): Promise<DirectoryDocument> {
  const { domain, baseUrl, fetch } = resolveAddress(address);
  const response = await expectOk(domain, await fetch(`${baseUrl}/.well-known/featherbook.json`));
  const document = (await response.json()) as DirectoryDocument;
  if (document.version !== PROTOCOL_VERSION || document.oprf.suite !== OPRF_SUITE)
    throw new UntrustedAnswerError(domain, "speaks another protocol version");
  if (document.domain !== domain)
    throw new UntrustedAnswerError(domain, "claims to be another domain");
  return document;
}

/** Talks to a verifier or to a directory. `attests` and the names of the keys tell what it offers. */
export class DirectoryClient {
  readonly domain: string;
  private readonly address: Required<ServerAddress>;

  constructor(private readonly options: DirectoryOptions) {
    this.domain = options.domain;
    this.address = resolveAddress(options);
  }

  /** What the directory offers today. Throws if its keys are not the pinned ones. */
  async info(): Promise<DirectoryDocument> {
    const document = await fetchDirectoryDocument(this.options);
    if (document.pubkey !== this.options.pubkey)
      throw new UntrustedAnswerError(this.domain, "does not have the pinned identity");
    for (const [name, key] of Object.entries(this.options.oprfKeys))
      if (document.oprf.keys[name] !== key)
        throw new UntrustedAnswerError(this.domain, `does not have the pinned key ${name}`);
    return document;
  }

  /** The time of the server in unix seconds. */
  async time(): Promise<number> {
    return (await this.challenge()).serverTime;
  }

  private async challenge() {
    const { challenge, expires_at } = await this.post<ChallengeResponse>("challenge", {});
    return { challenge, serverTime: expires_at - CHALLENGE_LIFETIME };
  }

  pinnedOprfKey(name: OprfKeyName): Uint8Array {
    const key = fromBase64(this.options.oprfKeys[name] ?? "");
    if (!key?.length) throw new TypeError(`No pinned key ${name} for ${this.domain}`);
    return key;
  }

  /** Sends a code to `tel:` identifiers. Finish with `confirm`. */
  async verifyPhone(identifier: string, keys: Signer[]): Promise<SessionResponse> {
    const challenges = await this.signChallenge(
      keys.map((key) => ({ signer: key, tags: [["i", identifier]] })),
    );
    return this.post<SessionResponse>("verify", { identifier, challenges });
  }

  /** `pubkeys` are the keys that were passed to `verifyPhone`. */
  async confirm(session: string, code: string, pubkeys: string[]): Promise<NostrEvent[]> {
    const answer = await this.post<AttestationsResponse>("confirm", { session, code });
    return this.checkAttestations(answer, pubkeys);
  }

  /** `owner` signs for the npub. It is only attested itself when it is listed in `keys`, too. */
  async verifyNostr(owner: Signer, keys: Signer[]): Promise<NostrEvent[]> {
    const identifier = `nostr:${owner.pubkey}`;
    const pubkeys = keys.map((key) => key.pubkey);
    const others = keys.filter((key) => key.pubkey !== owner.pubkey);
    const challenges = await this.signChallenge([
      { signer: owner, tags: [["i", identifier], ...pubkeys.map((key) => ["p", key])] },
      ...others.map((signer) => ({ signer, tags: [["i", identifier]] })),
    ]);
    const answer = await this.post<AttestationsResponse>("verify", { identifier, challenges });
    return this.checkAttestations(answer, pubkeys);
  }

  async renew(identifier: string, attestation: NostrEvent, key: Signer): Promise<NostrEvent> {
    const [challenge] = await this.signChallenge([{ signer: key, tags: [["i", identifier]] }]);
    const answer = await this.post<AttestationsResponse>("renew", {
      identifier,
      attestation,
      challenge,
    });
    const [renewed] = this.checkAttestations(answer, [key.pubkey]);
    if (!renewed || singleTag(renewed, "hash") !== singleTag(attestation, "hash"))
      throw new UntrustedAnswerError(this.domain, "renewed another identifier");
    return renewed;
  }

  /** One raw batch. `lookUpContacts` does the blinding and checks the proofs. */
  async evaluate(
    payload: EvaluatePayload,
    attestation: NostrEvent,
    key: Signer,
  ): Promise<EvaluateResponse> {
    return retryWhenBusy(async () => {
      const [auth] = await this.signChallenge([
        { signer: key, tags: [["payload", evaluatePayloadHash(payload)]] },
      ]);
      return this.post<EvaluateResponse>("evaluate", { ...payload, attestation, auth });
    });
  }

  private async signChallenge(
    requests: { signer: Signer; tags: string[][] }[],
  ): Promise<NostrEvent[]> {
    // Signed with the time of the server, because the clock of this device may be wrong.
    const { challenge, serverTime } = await this.challenge();
    const signed: NostrEvent[] = [];
    // One after another: remote signers may ask the user about each event.
    for (const { signer, tags } of requests)
      signed.push(
        await signer.signEvent({
          kind: KIND_CHALLENGE,
          created_at: serverTime,
          tags: [["challenge", challenge], ["domain", this.domain], ...tags],
          content: "",
        }),
      );
    return signed;
  }

  private checkAttestations(answer: AttestationsResponse, pubkeys: string[]): NostrEvent[] {
    const { attestations } = answer;
    const isGood = (event: unknown): event is NostrEvent =>
      isNostrEvent(event) &&
      event.kind === KIND_ATTESTATION &&
      event.pubkey === this.options.pubkey &&
      singleTag(event, "domain") === this.domain &&
      hasValidSignature(event);
    const attested = new Set(attestations.filter(isGood).map((event) => singleTag(event, "p")));
    if (attestations.length !== pubkeys.length || !pubkeys.every((key) => attested.has(key)))
      throw new UntrustedAnswerError(this.domain, "did not attest exactly the requested keys");
    return attestations;
  }

  private async post<T>(endpoint: string, body: object): Promise<T> {
    const response = await this.address.fetch(`${this.address.baseUrl}/v1/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await (await expectOk(this.domain, response)).json()) as T;
  }
}

import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { fromBase64 } from "./wire/encoding";
import type { Scheme } from "./wire/identifiers";
import {
  authorizationHeader,
  hasValidSignature,
  isNostrEvent,
  singleTag,
  type NostrEvent,
} from "./wire/nostrEvent";
import {
  CHALLENGE_LIFETIME,
  KIND_ATTESTATION,
  KIND_HTTP_AUTH,
  OPRF_SUITE,
  PROTOCOL_VERSION,
  type AttestationResponse,
  type Batch,
  type ChallengeResponse,
  type DirectoryDocument,
  type EvaluateResponse,
  type PassResponse,
  type SessionResponse,
} from "./wire/protocol";
import { resolveAddress, type ServerAddress } from "./address";
import { ANSWER_TIMEOUT_MS, expectOk, retryWhenBusy, UntrustedAnswerError } from "./http";
import type { Signer } from "./signer";

export interface DirectoryOptions extends ServerAddress {
  /** Pinned signing key. A directory that shows another one is refused. */
  pubkey: string;
  /** Pinned OPRF public keys by name, base64. Without pinning, the proofs would mean little. */
  oprfKeys: Record<string, string>;
}

/**
 * For a directory the user adds by hand: load it once, show its `relays`, then pin them together
 * with its `pubkey` and `oprf.keys`.
 */
export async function fetchDirectoryDocument(address: ServerAddress): Promise<DirectoryDocument> {
  const { domain, baseUrl, fetch } = resolveAddress(address);
  const signal = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
  const url = `${baseUrl}/.well-known/featherbook.json`;
  // Or the browser would answer for a server that is down.
  const response = await expectOk(domain, await fetch(url, { signal, cache: "no-store" }));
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

  /** The one key that this server answers lookups of a scheme with. */
  pinnedOprfKey(scheme: Scheme): { isCircle: boolean; publicKey: Uint8Array } {
    const [name, key] =
      Object.entries(this.options.oprfKeys).find(([known]) => known.startsWith(`${scheme}/`)) ?? [];
    const publicKey = fromBase64(key ?? "");
    if (!publicKey?.length) throw new TypeError(`No pinned key for ${scheme} at ${this.domain}`);
    return { isCircle: name === "tel/circle/1", publicKey };
  }

  /** Sends a code to a `tel:` identifier. Finish with `confirm`. */
  async verifyPhone(identifier: string, key: Signer): Promise<SessionResponse> {
    return this.postSigned("verify", { identifier, key: key.pubkey }, key);
  }

  /** `pubkey` belongs to the key that was passed to `verifyPhone`. */
  async confirm(session: string, code: string, pubkey: string): Promise<NostrEvent> {
    return this.checkAttestation(await this.post("confirm", { session, code }), pubkey);
  }

  /** `owner` holds the npub and signs once. `pubkey` is the key that gets the attestation. */
  async verifyNostr(owner: Signer, pubkey: string): Promise<NostrEvent> {
    const body = { identifier: `nostr:${owner.pubkey}`, key: pubkey };
    return this.checkAttestation(await this.postSigned("verify", body, owner), pubkey);
  }

  async renew(identifier: string, attestation: NostrEvent, key: Signer): Promise<NostrEvent> {
    const answer = await this.postSigned<AttestationResponse>(
      "renew",
      { identifier, attestation },
      key,
    );
    const renewed = this.checkAttestation(answer, key.pubkey);
    if (singleTag(renewed, "hash") !== singleTag(attestation, "hash"))
      throw new UntrustedAnswerError(this.domain, "renewed another identifier");
    return renewed;
  }

  /** One for each phone number and month. The verifier cannot see what it signs. */
  async signPass(
    month: string,
    blinded: string,
    attestation: NostrEvent,
    key: Signer,
  ): Promise<string> {
    const body = { month, blinded, attestation };
    return (await this.postSigned<PassResponse>("pass", body, key)).signed;
  }

  /** One raw batch. `lookUpContacts` does the blinding and checks the proofs. */
  async evaluate(batch: Batch, attestation: NostrEvent, key: Signer): Promise<EvaluateResponse> {
    return retryWhenBusy(() => this.postSigned("evaluate", { ...batch, attestation }, key));
  }

  private checkAttestation({ attestation }: AttestationResponse, pubkey: string): NostrEvent {
    const isGood =
      isNostrEvent(attestation) &&
      attestation.kind === KIND_ATTESTATION &&
      attestation.pubkey === this.options.pubkey &&
      singleTag(attestation, "domain") === this.domain &&
      singleTag(attestation, "p") === pubkey &&
      hasValidSignature(attestation);
    if (!isGood) throw new UntrustedAnswerError(this.domain, "did not attest the requested key");
    return attestation;
  }

  /** NIP-98, and a one-time challenge on top. */
  private async postSigned<T>(endpoint: string, body: object, signer: Signer): Promise<T> {
    const { challenge, serverTime } = await this.challenge();
    const event = await signer.signEvent({
      kind: KIND_HTTP_AUTH,
      // The clock of this device may be wrong.
      created_at: serverTime,
      tags: [
        // Always the public address, also when `baseUrl` leads to a server on this machine.
        ["u", `https://${this.domain}/v1/${endpoint}`],
        ["method", "POST"],
        ["payload", bytesToHex(sha256(utf8ToBytes(JSON.stringify(body))))],
        ["challenge", challenge],
      ],
      content: "",
    });
    return this.post(endpoint, body, { Authorization: authorizationHeader(event) });
  }

  private async post<T>(
    endpoint: string,
    body: object,
    headers: Record<string, string> = {},
  ): Promise<T> {
    const response = await this.address.fetch(`${this.address.baseUrl}/v1/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
    });
    return (await (await expectOk(this.domain, response)).json()) as T;
  }
}

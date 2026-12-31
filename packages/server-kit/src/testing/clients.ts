import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import {
  secretKeySigner,
  ServerError,
  type DirectoryClient,
  type EventTemplate,
  type NostrEvent,
  type Signer,
} from "@vextr/service-client";
import {
  authorizationHeader,
  KIND_HTTP_AUTH,
  signEvent,
  toBase64,
  type Batch,
  type ChallengeResponse,
  type ErrorBody,
} from "@vextr/service-client/wire";
import { startOfDay } from "../clock";
import type { ServerConfig } from "../config";
import type { TestServer } from "./testServer";

export const FAKE_CODE = "000000";
export const newKey = (): Signer => secretKeySigner(randomBytes(32));

let nextNumber = 601_000_000;
export const newPhone = (): string => `tel:+420${nextNumber++}`;

export async function attestPhone(
  client: DirectoryClient,
  identifier: string,
  key: Signer,
): Promise<NostrEvent> {
  const { session } = await client.verifyPhone(identifier, key);
  return client.confirm(session, FAKE_CODE, key.pubkey);
}

/** A lookup of `count` random phone numbers. */
export const phoneBatch = (count: number): Batch => ({
  scheme: "tel",
  blinded: Array.from({ length: count }, () =>
    toBase64(ristretto255_oprf.voprf.blind(randomBytes(20)).blinded),
  ),
});

/** What a client may get wrong in a signed request. An undefined tag is left out. */
export interface Mistakes extends Partial<Omit<EventTemplate, "tags">> {
  tags?: Record<string, string | undefined>;
}

/** The `Authorization` of a request, made by hand and with the clock of the server. */
export async function authorizationFor<C extends ServerConfig>(
  server: TestServer<C>,
  endpoint: string,
  body: object,
  key: Signer,
  { tags, ...change }: Mistakes = {},
): Promise<string> {
  const { domain } = server.config;
  const answer = await server.fetchFrom()(`https://${domain}/v1/challenge`, { method: "POST" });
  const { challenge } = (await answer.json()) as ChallengeResponse;
  const all = {
    u: `https://${domain}/v1/${endpoint}`,
    method: "POST",
    payload: bytesToHex(sha256(utf8ToBytes(JSON.stringify(body)))),
    challenge,
    ...tags,
  };
  const event = await key.signEvent({
    kind: KIND_HTTP_AUTH,
    created_at: server.now(),
    tags: Object.entries(all).flatMap(([name, value]) => (value === undefined ? [] : [[name, value]])),
    content: "",
    ...change,
  });
  return authorizationHeader(event);
}

/** Sends JSON past the client. */
export const postTo = <C extends ServerConfig>(
  server: TestServer<C>,
  endpoint: string,
  body: object | string,
  headers: Record<string, string> = {},
): Promise<Response> =>
  server.fetchFrom()(`https://${server.config.domain}/v1/${endpoint}`, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers,
  });

/** Sends a signed request, as somebody with a modified client could. */
export async function sendSigned<C extends ServerConfig>(
  server: TestServer<C>,
  endpoint: string,
  body: object,
  key: Signer,
  mistakes?: Mistakes,
): Promise<Response> {
  const Authorization = await authorizationFor(server, endpoint, body, key, mistakes);
  return postTo(server, endpoint, body, { Authorization });
}

/** An attestation made by hand, as a dishonest verifier could. `tags` replace the usual ones. */
export function forgeAttestation(
  verifierKey: Uint8Array,
  pubkey: string,
  tags: Record<string, string>,
): NostrEvent {
  const now = Math.floor(Date.now() / 1000);
  const all = {
    p: pubkey,
    hash: bytesToHex(randomBytes(32)),
    domain: "verify.test",
    scheme: "tel",
    verified_at: String(startOfDay(now)),
    expiration: String(now + 1000),
    ...tags,
  };
  return signEvent(
    { kind: 1599, created_at: startOfDay(now), tags: Object.entries(all), content: "" },
    verifierKey,
  );
}

/** The error a call was refused with. Fails when it was not refused. */
export async function refusal(call: Promise<unknown>): Promise<ServerError> {
  try {
    await call;
  } catch (error) {
    if (error instanceof ServerError) return error;
    throw error;
  }
  throw new Error("expected the server to refuse");
}

export const codeOf = async (call: Promise<unknown>): Promise<string> => (await refusal(call)).code;

export const errorOf = async (response: Response): Promise<string> =>
  ((await response.json()) as ErrorBody).error;

/** How often each outcome happened, "ok" for success. */
export async function outcomes(calls: Promise<unknown>[]): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const result of await Promise.allSettled(calls)) {
    const outcome =
      result.status === "fulfilled"
        ? "ok"
        : result.reason instanceof ServerError
          ? result.reason.code
          : String(result.reason);
    counts[outcome] = (counts[outcome] ?? 0) + 1;
  }
  return counts;
}

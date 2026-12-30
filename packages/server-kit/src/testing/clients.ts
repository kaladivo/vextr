import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";
import {
  secretKeySigner,
  ServerError,
  type DirectoryClient,
  type NostrEvent,
  type Purpose,
  type Signer,
} from "@vextr/service-client";
import {
  signEvent,
  toBase64,
  type ErrorBody,
  type EvaluatePayload,
} from "@vextr/service-client/wire";

export const FAKE_CODE = "000000";
export const newKey = (): Signer => secretKeySigner(randomBytes(32));

let nextNumber = 601_000_000;
export const newPhone = (): string => `tel:+420${nextNumber++}`;

export async function attestPhone(
  client: DirectoryClient,
  identifier: string,
  key: Signer,
): Promise<NostrEvent> {
  const { session } = await client.verifyPhone(identifier, [key]);
  const [attestation] = await client.confirm(session, FAKE_CODE, [key.pubkey]);
  if (!attestation) throw new Error("no attestation");
  return attestation;
}

/** A lookup of `count` random phone numbers. */
export const phoneBatch = (count: number, purpose: Purpose): EvaluatePayload => ({
  scheme: "tel",
  purposes: [purpose],
  blinded: Array.from({ length: count }, () =>
    toBase64(ristretto255_oprf.voprf.blind(randomBytes(20)).blinded),
  ),
});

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
    verified_at: String(now),
    expiration: String(now + 1000),
    ...tags,
  };
  return signEvent(
    { kind: 1599, created_at: now, tags: Object.entries(all), content: "" },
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

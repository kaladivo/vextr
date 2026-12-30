import { randomBytes } from "@noble/hashes/utils.js";
import {
  secretKeySigner,
  ServerError,
  type DirectoryClient,
  type NostrEvent,
  type Signer,
} from "../../src/client";
import type { ErrorBody } from "../../src/shared/protocol";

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

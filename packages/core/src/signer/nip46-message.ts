import { signEvent, type NostrEvent } from "../event";
import { KIND } from "../kinds";
import { conversationKey, nip44Decrypt, nip44Encrypt } from "../nip44";
import { parsed, readFields, readJson, readText } from "../parse";
import type { Hex, KeyPair, Secp } from "../secp";
import { unixNow } from "../time";

const MAX_TEXT = 262_144;

export type Response = { readonly id: string; readonly result: string; readonly error: string };

export function requestEvent(
  secp: Secp,
  client: KeyPair,
  signer: Hex,
  request: { readonly id: string; readonly method: string; readonly params: readonly string[] },
): NostrEvent {
  const content = nip44Encrypt(JSON.stringify(request), conversationKey(secp, client, signer));
  return signEvent(secp, { kind: KIND.remoteSigning, created_at: unixNow(), tags: [["p", signer]], content }, client);
}

/** Null for anything that is not a readable answer. */
export function readResponse(secp: Secp, client: KeyPair, event: NostrEvent): Response | null {
  return parsed(() => {
    const text = nip44Decrypt(event.content, conversationKey(secp, client, event.pubkey));
    const { id, result, error } = readFields(readJson(text, "response"), "response");
    return { id: readText(id, "id", 200), result: readResult(result), error: readResult(error) };
  });
}

/** Results are strings, but signers also send null and plain JSON. */
function readResult(value: unknown): string {
  if (value === undefined || value === null) return "";
  return readText(typeof value === "string" ? value : JSON.stringify(value), "result", MAX_TEXT);
}

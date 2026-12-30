import { MINUTE } from "../clock";
import { ApiError } from "../http/errors";
import {
  hasValidSignature,
  isNostrEvent,
  singleTag,
  tagValues,
  type NostrEvent,
} from "../shared/nostrEvent";
import { KIND_BLOSSOM_AUTH } from "../shared/protocol";

const MAX_CLOCK_AHEAD = MINUTE;

export interface BlobAuthorization {
  pubkey: string;
  covers(sha256: string): boolean;
}

/** Checks a BUD-11 token. The caller still has to ask whether it covers the blob. */
export function authorize(
  request: Request,
  action: "upload" | "delete",
  domain: string,
  now: number,
): BlobAuthorization {
  const event = parseHeader(request.headers.get("authorization"));
  const servers = tagValues(event, "server");
  const expiration = singleTag(event, "expiration") ?? "";
  if (event.kind !== KIND_BLOSSOM_AUTH) throw unauthorized(`must be kind ${KIND_BLOSSOM_AUTH}`);
  if (event.created_at > now + MAX_CLOCK_AHEAD) throw unauthorized("is from the future");
  if (!/^\d{1,12}$/.test(expiration) || Number(expiration) <= now)
    throw unauthorized("has expired");
  if (singleTag(event, "t") !== action) throw unauthorized(`must have the action ${action}`);
  if (servers.length > 0 && !servers.includes(domain)) throw unauthorized("is for another server");
  if (!hasValidSignature(event)) throw unauthorized("has a wrong signature");
  const hashes = tagValues(event, "x");
  return { pubkey: event.pubkey, covers: (sha256) => hashes.includes(sha256) };
}

export const unauthorized = (problem: string): ApiError =>
  new ApiError(401, "unauthorized", `Authorization ${problem}`);

function parseHeader(header: string | null): NostrEvent {
  const token = /^Nostr ([A-Za-z0-9+/_=-]+)$/i.exec(header ?? "")?.[1];
  if (!token) throw unauthorized("is required");
  try {
    // Buffer reads base64url and the plain base64 that older clients send.
    const event: unknown = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    if (isNostrEvent(event)) return event;
  } catch {
    // Falls through to the same answer as a wrong shape.
  }
  throw unauthorized("is not a nostr event");
}

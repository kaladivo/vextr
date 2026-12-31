import { isNostrEvent, type NostrEvent } from "@vextr/service-client/wire";
import { ApiError } from "./errors";

/** The event in `Authorization: Nostr <base64>`, as in NIP-98 and Blossom. Nothing in it is checked yet. */
export function authorizationEvent(request: Request): NostrEvent {
  const header = request.headers.get("authorization") ?? "";
  const token = /^Nostr ([A-Za-z0-9+/_=-]+)$/i.exec(header)?.[1];
  if (!token) throw unauthorized("is required");
  try {
    // Buffer reads base64, which NIP-98 uses, and base64url, which Blossom uses.
    const event: unknown = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    if (isNostrEvent(event)) return event;
  } catch {
    // Falls through to the same answer as a wrong shape.
  }
  throw unauthorized("is not a nostr event");
}

export const unauthorized = (problem: string): ApiError =>
  new ApiError(401, "unauthorized", `Authorization ${problem}`);

/** Has its own code and our time, because only the person can set the clock of a device. */
export const wrongClock = (now: number): ApiError =>
  new ApiError(401, "wrong_clock", "The clock of the client is wrong", { time: now });

import { MINUTE } from "../clock";
import { ApiError, invalidRequest } from "../http/errors";
import { hasValidSignature, isNostrEvent, singleTag, type NostrEvent } from "../shared/nostrEvent";
import { KIND_CHALLENGE } from "../shared/protocol";

/** The challenge itself is short-lived. This only has to tolerate phones with a wrong clock. */
const MAX_CLOCK_DIFFERENCE = 10 * MINUTE;

/** Checks everything about a kind 22299 event except whether its challenge is still unused. */
export function checkChallengeEvent(value: unknown, domain: string, now: number): NostrEvent {
  if (!isNostrEvent(value)) throw invalidRequest("Challenge response is not a nostr event");
  if (value.kind !== KIND_CHALLENGE)
    throw new ApiError(
      400,
      "invalid_challenge",
      `Challenge response must be kind ${KIND_CHALLENGE}`,
    );
  if (singleTag(value, "domain") !== domain)
    throw new ApiError(400, "invalid_challenge", "Challenge response is for another domain");
  if (Math.abs(now - value.created_at) > MAX_CLOCK_DIFFERENCE)
    throw new ApiError(400, "invalid_challenge", "Challenge response is too old or in the future");
  if (!hasValidSignature(value))
    throw new ApiError(401, "invalid_signature", "Challenge response has a wrong signature");
  return value;
}

export function challengeOf(event: NostrEvent): string {
  return singleTag(event, "challenge") ?? "";
}

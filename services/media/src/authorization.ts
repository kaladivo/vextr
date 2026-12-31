import { authorizationEvent, unauthorized, wrongClock } from "@vextr/server-kit";
import {
  hasValidSignature,
  KIND_BLOSSOM_AUTH,
  singleTag,
  tagValues,
} from "@vextr/service-client/wire";

/** Checks a BUD-11 token for one blob. */
export function authorize(
  request: Request,
  action: "upload" | "delete",
  sha256: string,
  domain: string,
  now: number,
): { pubkey: string } {
  const event = authorizationEvent(request);
  const servers = tagValues(event, "server");
  const expiration = Number(singleTag(event, "expiration") ?? NaN);
  if (event.kind !== KIND_BLOSSOM_AUTH) throw unauthorized(`must be kind ${KIND_BLOSSOM_AUTH}`);
  if (Number.isNaN(expiration)) throw unauthorized("has no expiration");
  if (event.created_at > now || expiration <= now) throw wrongClock(now);
  if (singleTag(event, "t") !== action) throw unauthorized(`must have the action ${action}`);
  if (servers.length > 0 && !servers.includes(domain)) throw unauthorized("is for another server");
  if (!tagValues(event, "x").includes(sha256)) throw unauthorized("does not name this blob");
  if (!hasValidSignature(event)) throw unauthorized("has a wrong signature");
  return event;
}

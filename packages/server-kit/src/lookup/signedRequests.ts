import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { hasValidSignature, KIND_HTTP_AUTH, singleTag } from "@vextr/service-client/wire";
import { MINUTE, type Clock } from "../clock";
import { authorizationEvent, unauthorized, wrongClock } from "../http/authorization";
import type { Challenges } from "./challenges";

/** The challenge is what makes a request fresh. NIP-98 wants a time as well. */
const MAX_CLOCK_DIFFERENCE = 10 * MINUTE;

export interface Signature {
  pubkey: string;
  /** SHA-256 of the body, hex. */
  payload: string;
}

/** Requests signed as in NIP-98. A `challenge` tag of our own makes every signature work only once. */
export class SignedRequests {
  constructor(
    private readonly domain: string,
    private readonly clock: Clock,
    /** Without them a request can be repeated. That only fits calls that change nothing the second time. */
    private readonly challenges?: Challenges,
  ) {}

  check(request: Request, body: Uint8Array): Signature {
    const event = authorizationEvent(request);
    const { pathname, search } = new URL(request.url);
    const payload = bytesToHex(sha256(body));
    if (event.kind !== KIND_HTTP_AUTH) throw unauthorized(`must be kind ${KIND_HTTP_AUTH}`);
    // Our own domain, because the Host header is the client's word.
    if (singleTag(event, "u") !== `https://${this.domain}${pathname}${search}`)
      throw unauthorized("is for another address");
    if (singleTag(event, "method") !== request.method) throw unauthorized("is for another method");
    if (singleTag(event, "payload") !== payload) throw unauthorized("is for another body");
    if (Math.abs(this.clock() - event.created_at) > MAX_CLOCK_DIFFERENCE) throw wrongClock();
    if (!hasValidSignature(event)) throw unauthorized("has a wrong signature");
    this.challenges?.consume(singleTag(event, "challenge") ?? "");
    return { pubkey: event.pubkey, payload };
  }
}

import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes, randomBytes } from "@noble/hashes/utils.js";
import type { ChallengeResponse } from "@vextr/service-client/wire";
import { timingSafeEqual } from "node:crypto";
import { MINUTE, type Clock } from "../clock";
import { ApiError } from "../http/errors";
import type { UsedIds } from "../store/usedIds";

const LIFETIME = 5 * MINUTE;
const NONCE_BYTES = 16;
const BODY_BYTES = NONCE_BYTES + 4;
const MAC_BYTES = 32;
const FORMAT = new RegExp(`^[0-9a-f]{${2 * (BODY_BYTES + MAC_BYTES)}}$`);

/** A challenge is `nonce || expiry || HMAC(nonce || expiry)`, so nothing is stored until it is used. */
export class Challenges {
  constructor(
    private readonly key: Uint8Array,
    private readonly usedIds: UsedIds,
    private readonly clock: Clock,
  ) {}

  issue(): ChallengeResponse {
    const expiresAt = this.clock() + LIFETIME;
    const expiry = new Uint8Array(4);
    new DataView(expiry.buffer).setUint32(0, expiresAt);
    const body = concatBytes(randomBytes(NONCE_BYTES), expiry);
    return { challenge: bytesToHex(concatBytes(body, this.mac(body))), expires_at: expiresAt };
  }

  /** Throws unless the challenge is ours, unexpired and used for the first time. */
  consume(challenge: string): void {
    const invalid = new ApiError(400, "invalid_challenge", "Challenge is unknown, expired or used");
    if (!FORMAT.test(challenge)) throw invalid;
    const bytes = hexToBytes(challenge);
    const body = bytes.subarray(0, BODY_BYTES);
    if (!timingSafeEqual(this.mac(body), bytes.subarray(BODY_BYTES))) throw invalid;
    const expiresAt = new DataView(body.buffer, body.byteOffset).getUint32(NONCE_BYTES);
    if (expiresAt <= this.clock()) throw invalid;
    if (!this.usedIds.use(bytesToHex(body), expiresAt)) throw invalid;
  }

  private mac(body: Uint8Array): Uint8Array {
    return hmac(sha256, this.key, body);
  }
}

import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { bytesToHex, concatBytes, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { MINUTE, type Clock } from "../clock";
import { ApiError } from "../http/errors";
import type { SessionResponse } from "../shared/protocol";
import type { RateLimits } from "../store/rateLimits";
import type { UsedIds } from "../store/usedIds";

export const SESSION_LIFETIME = 10 * MINUTE;
const MAX_ATTEMPTS = 5;
const NONCE_BYTES = 24;

export interface Session {
  id: string;
  identifier: string;
  pubkeys: string[];
  smsReference: string;
  expiresAt: number;
}

/** The client carries the whole session, encrypted. We only store attempts and finished sessions. */
export class Sessions {
  constructor(
    private readonly key: Uint8Array,
    private readonly rateLimits: RateLimits,
    private readonly usedIds: UsedIds,
    private readonly clock: Clock,
  ) {}

  create(data: Pick<Session, "identifier" | "pubkeys" | "smsReference">): SessionResponse {
    const expiresAt = this.clock() + SESSION_LIFETIME;
    const session: Session = { ...data, id: bytesToHex(randomBytes(16)), expiresAt };
    const nonce = randomBytes(NONCE_BYTES);
    const sealed = xchacha20poly1305(this.key, nonce).encrypt(utf8ToBytes(JSON.stringify(session)));
    const token = Buffer.from(concatBytes(nonce, sealed)).toString("base64url");
    return { session: token, expires_at: expiresAt };
  }

  /** Opens a session and counts one attempt against it. */
  attempt(token: string): Session {
    const session = this.open(token);
    if (session.expiresAt <= this.clock() || this.usedIds.isUsed(session.id)) throw expired();
    const exceeded = this.rateLimits.take([
      { key: `session:${session.id}`, max: MAX_ATTEMPTS, window: SESSION_LIFETIME },
    ]);
    if (exceeded)
      throw new ApiError(429, "too_many_attempts", "Too many wrong codes, request a new one");
    return session;
  }

  /** Throws if a parallel request finished the same session first. */
  finish(session: Session): void {
    if (!this.usedIds.use(session.id, session.expiresAt)) throw expired();
  }

  private open(token: string): Session {
    const bytes = new Uint8Array(Buffer.from(token, "base64url"));
    try {
      const cipher = xchacha20poly1305(this.key, bytes.subarray(0, NONCE_BYTES));
      const json = new TextDecoder().decode(cipher.decrypt(bytes.subarray(NONCE_BYTES)));
      return JSON.parse(json) as Session;
    } catch {
      throw expired();
    }
  }
}

const expired = (): ApiError =>
  new ApiError(400, "session_expired", "Session is unknown, expired or finished");

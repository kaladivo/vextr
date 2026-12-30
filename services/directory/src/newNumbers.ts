import type { Database } from "bun:sqlite";
import {
  ApiError,
  DAY,
  MAX_VERIFIED_AGE,
  YEAR,
  type Clock,
  type Metrics,
  type RateLimits,
} from "@vextr/server-kit";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS known_numbers (
    holder TEXT PRIMARY KEY, expires_at INTEGER NOT NULL
  ) WITHOUT ROWID;
`;

/**
 * A verifier could sign made-up numbers and use the lookups of each one. So it can only bring a few
 * new numbers per day. Numbers that keep coming back are never held up.
 */
export class NewNumbers {
  constructor(
    private readonly db: Database,
    private readonly maxPerDay: number,
    private readonly rateLimits: RateLimits,
    private readonly metrics: Metrics,
    private readonly clock: Clock,
  ) {
    db.run(SCHEMA);
  }

  /** `holder` stands for one number at one verifier. Throws when it is one too many today. */
  admit(holder: string, verifier: string): void {
    const now = this.clock();
    const expiresAt = this.expiryOf(holder);
    if (expiresAt <= now) this.takePlace(verifier);
    // Not at every lookup, because then the disk would show when somebody was last here.
    if (expiresAt < now + YEAR) this.remember(holder, now + MAX_VERIFIED_AGE);
  }

  deleteExpired(): void {
    this.db.query("DELETE FROM known_numbers WHERE expires_at <= ?").run(this.clock());
  }

  private takePlace(verifier: string): void {
    const exceeded = this.rateLimits.take([
      { key: `new_numbers:${verifier}`, max: this.maxPerDay, window: DAY },
    ]);
    if (exceeded) {
      this.metrics.alert(`verifier_daily_limit ${verifier}`);
      throw new ApiError(
        429,
        "verifier_daily_limit",
        "This verifier vouched for too many new numbers today",
        { retryAfter: exceeded.retryAfter },
      );
    }
    this.metrics.count(`new_number ${verifier}`);
  }

  /** 0 for a number that was never here. */
  private expiryOf(holder: string): number {
    const row = this.db
      .query<{ expiresAt: number }, [string]>(
        "SELECT expires_at AS expiresAt FROM known_numbers WHERE holder = ?",
      )
      .get(holder);
    return row?.expiresAt ?? 0;
  }

  private remember(holder: string, expiresAt: number): void {
    this.db
      .query("INSERT OR REPLACE INTO known_numbers (holder, expires_at) VALUES (?, ?)")
      .run(holder, expiresAt);
  }
}

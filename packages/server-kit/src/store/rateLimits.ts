import type { Database } from "bun:sqlite";
import type { Clock } from "../clock";

export interface Limit {
  key: string;
  max: number;
  window: number;
  amount?: number;
}

export interface Exceeded {
  limit: Limit;
  retryAfter: number;
}

const SLICES = 12;

/**
 * Sliding windows, kept as one counter per slice of a window. A hit counts for the whole window
 * plus the rest of its slice, so no window ever holds more than `max`.
 * Limits per IP start again at midnight UTC, because `IpHasher` then gives every IP another key.
 */
export class RateLimits {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  /** Counts against all limits, or against none when one of them is exceeded. */
  take(limits: Limit[]): Exceeded | undefined {
    return this.db.transaction(() => {
      const now = this.clock();
      for (const limit of limits) {
        const { used, oldest } = this.usage(limit.key, now);
        if (used + (limit.amount ?? 1) > limit.max)
          return { limit, retryAfter: (oldest ?? now + limit.window) - now };
      }
      for (const limit of limits) this.add(limit, now);
      return undefined;
    })();
  }

  private usage(key: string, now: number): { used: number; oldest: number | null } {
    const row = this.db
      .query<{ used: number; oldest: number | null }, [string, number]>(
        `SELECT coalesce(sum(amount), 0) AS used, min(expires_at) AS oldest
         FROM counters WHERE key = ? AND expires_at > ?`,
      )
      .get(key, now);
    return row ?? { used: 0, oldest: null };
  }

  private add({ key, window, amount = 1 }: Limit, now: number): void {
    const slice = Math.ceil(window / SLICES);
    const sliceEnd = (Math.floor(now / slice) + 1) * slice;
    this.db
      .query(
        `INSERT INTO counters (key, expires_at, amount) VALUES (?, ?, ?)
         ON CONFLICT DO UPDATE SET amount = amount + excluded.amount`,
      )
      .run(key, sliceEnd + window, amount);
  }
}

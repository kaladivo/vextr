import type { Database } from "bun:sqlite";
import { DAY, WEEK, type Clock } from "../clock";

const REGRANT_INTERVAL = 30 * DAY;

export type QuotaResult =
  { ok: true; remaining: number } | { ok: false; remaining: number; retryAfter: number };

interface Balance {
  available: number;
  refilledAt: number;
  /** When it last got a full quota at once. */
  grantedAt: number;
}

/**
 * Everyone starts with a full quota, which also caps what weekly refills can add up to. Verifying
 * the identifier again grants a full one, at most once in 30 days.
 */
export class LookupQuotas {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
    private readonly quota: number,
    private readonly perWeek: number,
  ) {}

  take(identifier: string, units: number, verifiedAt: number): QuotaResult {
    const balance = this.current(identifier, verifiedAt);
    const { available, refilledAt } = balance;
    const missing = units - available;
    if (missing > 0) {
      const refillAt = refilledAt + Math.ceil(missing / this.perWeek) * WEEK;
      return { ok: false, remaining: available, retryAfter: refillAt - this.clock() };
    }
    const remaining = available - units;
    this.save(identifier, { ...balance, available: remaining });
    return { ok: true, remaining };
  }

  private current(identifier: string, verifiedAt: number): Balance {
    const now = this.clock();
    const full = { available: this.quota, refilledAt: now, grantedAt: now };
    const row = this.db
      .query<Balance, [string]>(
        `SELECT remaining AS available, refilled_at AS refilledAt, granted_at AS grantedAt
         FROM quotas WHERE identifier_hash = ?`,
      )
      .get(identifier);
    if (!row) return full;
    if (verifiedAt > row.grantedAt && now >= row.grantedAt + REGRANT_INTERVAL) return full;
    const weeks = Math.floor((now - row.refilledAt) / WEEK);
    const available = row.available + weeks * this.perWeek;
    return available >= this.quota
      ? full
      : { ...row, available, refilledAt: row.refilledAt + weeks * WEEK };
  }

  private save(identifier: string, { available, refilledAt, grantedAt }: Balance): void {
    // Once refilled the row says nothing a missing row would not, so it can expire then.
    const fullAt = refilledAt + Math.ceil((this.quota - available) / this.perWeek) * WEEK;
    this.db
      .query(
        `INSERT OR REPLACE INTO quotas
           (identifier_hash, remaining, refilled_at, granted_at, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(identifier, available, refilledAt, grantedAt, fullAt);
  }
}

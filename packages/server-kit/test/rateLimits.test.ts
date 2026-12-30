import { afterAll, expect, test } from "bun:test";
import { DAY, HOUR, WEEK } from "../src/clock";
import { deleteExpired, openDatabase } from "../src/store/database";
import { LookupQuotas } from "../src/store/lookupQuotas";
import { RateLimits } from "../src/store/rateLimits";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "vextr-limits-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));
const openTemporary = () => openDatabase(mkdtempSync(join(directory, "db-")));

test("no window of any position ever holds more than the limit", () => {
  let now = 1_800_000_000;
  const limits = new RateLimits(openTemporary(), () => now);
  const accepted: number[] = [];
  for (let step = 0; step < 2000; step++) {
    now += 1 + ((step * 7919) % 97);
    const exceeded = limits.take([
      { key: "hour", max: 3, window: HOUR },
      { key: "day", max: 5, window: DAY },
    ]);
    if (!exceeded) accepted.push(now);
    else expect(exceeded.retryAfter).toBeGreaterThan(0);
  }
  const most = (window: number) =>
    Math.max(
      ...accepted.map((end) => accepted.filter((at) => at <= end && at > end - window).length),
    );
  expect(accepted.length).toBeGreaterThan(5);
  expect(most(HOUR)).toBe(3);
  expect(most(DAY)).toBe(5);
});

test("Retry-After is long enough", () => {
  let now = 1_800_000_123;
  const limits = new RateLimits(openTemporary(), () => now);
  const take = () => limits.take([{ key: "a", max: 1, window: HOUR }]);
  expect(take()).toBeUndefined();
  now += take()?.retryAfter ?? 0;
  expect(take()).toBeUndefined();
});

test("a lookup quota refills weekly up to its cap and leaves no row behind", () => {
  let now = 1_800_000_000;
  const db = openTemporary();
  const quotas = new LookupQuotas(db, () => now, 1000, 100);
  expect(quotas.take("a", 950, 0)).toEqual({ ok: true, remaining: 50 });
  expect(quotas.take("a", 100, 0)).toEqual({ ok: false, remaining: 50, retryAfter: WEEK });
  now += WEEK - 1;
  expect(quotas.take("a", 100, 0).ok).toBe(false);
  now += 1;
  expect(quotas.take("a", 100, 0)).toEqual({ ok: true, remaining: 50 });
  expect(quotas.take("a", 351, 0)).toMatchObject({ ok: false, retryAfter: 4 * WEEK });
  now += 100 * WEEK;
  expect(quotas.take("a", 1000, 0)).toEqual({ ok: true, remaining: 0 });
  now += 10 * WEEK;
  deleteExpired(db, now);
  expect(db.query("SELECT count(*) AS n FROM quotas").get()).toEqual({ n: 0 });
});

test("verifying again restores a full lookup quota at most once in 30 days", () => {
  let now = 1_000_000;
  const quotas = new LookupQuotas(openTemporary(), () => now, 1000, 10);
  const verifiedFirst = now - 1;
  expect(quotas.take("a", 1000, verifiedFirst)).toEqual({ ok: true, remaining: 0 });
  now += 29 * DAY;
  const verifiedAgain = now;
  expect(quotas.take("a", 1000, verifiedAgain).ok).toBe(false);
  now += DAY;
  expect(quotas.take("a", 1000, verifiedFirst).ok).toBe(false);
  expect(quotas.take("a", 1000, verifiedAgain)).toEqual({ ok: true, remaining: 0 });
  now += 30 * DAY;
  expect(quotas.take("a", 1000, verifiedAgain).ok).toBe(false);
});

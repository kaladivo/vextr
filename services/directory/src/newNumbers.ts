import { ApiError, DAY, type Metrics, type RateLimits } from "@vextr/server-kit";

/**
 * A verifier could sign made-up numbers and use the lookups of each one. So it can only bring a few
 * new numbers per day. The result is called for each of them and throws when it is one too many.
 */
export const limitNewNumbers =
  (maxPerDay: number, rateLimits: RateLimits, metrics: Metrics) =>
  (verifier: string): void => {
    const exceeded = rateLimits.take([
      { key: `new_numbers:${verifier}`, max: maxPerDay, window: DAY },
    ]);
    if (exceeded) {
      metrics.alert(`verifier_daily_limit ${verifier}`);
      throw new ApiError(
        429,
        "verifier_daily_limit",
        "This verifier vouched for too many new numbers today",
        { retryAfter: exceeded.retryAfter },
      );
    }
    metrics.count(`new_number ${verifier}`);
  };

export const MINUTE = 60;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Wraps and seals are dated up to this far back, so their times say little to people who read a relay later. */
export const WRAP_NOISE = DAY;

/** How long a reader asks for the body of an offer. */
export const POINTER_LIFETIME = 35 * DAY;

/** Unix seconds. Every function that depends on time takes `now` as an argument. */
export function unixNow(): number {
  return Math.floor(Date.now() / 1000);
}

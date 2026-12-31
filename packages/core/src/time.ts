export const MINUTE = 60;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Wraps and seals are dated up to this far back, so their times say little to people who read a relay later. */
export const WRAP_NOISE = DAY;

/** How long a reader asks for the body of an offer. */
export const POINTER_LIFETIME = 35 * DAY;

/** In UTC, such as `2027-01`. */
export type Month = string;
export const monthOf = (time: number): Month => new Date(time * 1000).toISOString().slice(0, 7);

/** Unix seconds. Every function that depends on time takes `now` as an argument. */
export function unixNow(): number {
  return Math.floor(Date.now() / 1000);
}

/** Current unix time in seconds. Injected so tests can move time. */
export type Clock = () => number;

export const systemClock: Clock = () => Math.floor(Date.now() / 1000);

export const MINUTE = 60;
export const HOUR = 3600;
export const DAY = 86400;
export const WEEK = 7 * DAY;
export const YEAR = 365 * DAY;

export const startOfDay = (time: number): number => time - (time % DAY);

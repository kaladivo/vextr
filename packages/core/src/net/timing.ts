/** Milliseconds for measuring waits. The user or the network can set `Date.now()` back by hours. */
export const clock = () => performance.now();

/** Milliseconds. */
export type Timing = {
  readonly connectTimeout: number;
  readonly answerTimeout: number;
  readonly retryBase: number;
  readonly retryMax: number;
  /** How long to stay away from a relay that floods or sends garbage, and from a request it refuses. */
  readonly hostileDelay: number;
  /** A connection that lived this long resets the reconnect delay. */
  readonly stableAfter: number;
  readonly idleClose: number;
  readonly heartbeat: number;
  readonly eventInterval: number;
  readonly requestInterval: number;
};

export const DEFAULT_TIMING: Timing = {
  connectTimeout: 10_000,
  answerTimeout: 15_000,
  retryBase: 1_000,
  retryMax: 300_000,
  hostileDelay: 600_000,
  stableAfter: 30_000,
  idleClose: 15_000,
  heartbeat: 45_000,
  eventInterval: 210,
  requestInterval: 60,
};

/** Doubles per attempt from 0. The random half keeps many phones from returning at the same moment. */
export function backoff(attempt: number, timing: Timing): number {
  const full = Math.min(timing.retryMax, timing.retryBase * 2 ** Math.min(attempt, 30));
  return full / 2 + (Math.random() * full) / 2;
}

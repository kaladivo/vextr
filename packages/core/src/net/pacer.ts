import { clock } from "./timing";

/** Spaces out one kind of message to one relay. Shared by all connections to it, because relays limit by IP. */
export type Pacer = {
  /** Milliseconds until the next message may go out. */
  delay(): number;
  /** Records that a message goes out now. */
  take(): void;
  /** Nothing goes out for this long. */
  pause(ms: number): void;
};

export function createPacer(intervalMs: number): Pacer {
  let nextAt = 0;
  const later = (ms: number) => {
    nextAt = Math.max(nextAt, clock() + ms);
  };
  return {
    delay: () => Math.max(0, nextAt - clock()),
    take: () => later(intervalMs),
    pause: later,
  };
}

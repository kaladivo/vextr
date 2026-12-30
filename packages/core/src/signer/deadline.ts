import type { Pool } from "../net/pool";
import { createTimer, type Timer } from "../net/timer";

/**
 * A timer that stands still while the app is in the background and starts anew when it returns. The user is probably in
 * the signer app meanwhile, and the answer needs a moment to arrive after that.
 */
export function createDeadline(pool: Pool, expire: () => void): Timer {
  let duration = 0;
  let forget = () => {};
  const timer = createTimer(() => {
    if (pool.isPaused()) return;
    forget();
    expire();
  });
  return {
    set(ms) {
      duration = ms;
      timer.set(ms);
      forget();
      forget = pool.onResume(() => timer.set(duration));
    },
    clear() {
      timer.clear();
      forget();
    },
  };
}

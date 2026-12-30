import { useEffect, useState } from "react";
import type { Seconds } from "@/model";

const secondsUntil = (at: Seconds | null) => (at === null ? 0 : Math.max(0, at - Math.floor(Date.now() / 1000)));

/** Counts down to a moment. 0 when it has passed. */
export const useSecondsLeft = (at: Seconds | null) => {
  const [, tick] = useState(0);
  const left = secondsUntil(at);
  const isRunning = left > 0;
  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => tick((count) => count + 1), 1000);
    return () => clearInterval(timer);
  }, [isRunning]);
  return left;
};

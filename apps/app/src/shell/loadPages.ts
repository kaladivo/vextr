import { ctx } from "expo-router/_ctx";
import { useEffect } from "react";

/** Safari does not know when it is idle. */
const SOON = 500;

const loadPages = () => {
  if (!navigator.onLine && !navigator.serviceWorker?.controller) return;
  for (const page of ctx.keys()) if (!page.startsWith("./dev-")) void ctx(page);
};

/**
 * Loads the code of all pages when the first one is there. React shows a page that has to load its code first as an
 * empty one for 300 ms, however fast the code comes.
 */
export const useLoadPages = () =>
  useEffect(() => {
    if (__DEV__) return;
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(loadPages, SOON);
      return () => clearTimeout(timer);
    }
    const idle = requestIdleCallback(loadPages);
    return () => cancelIdleCallback(idle);
  }, []);

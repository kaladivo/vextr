const HOUR = 3_600_000;

/** Of this page. `scripts/serviceWorker.ts` writes it into a finished export, so there is none while developing. */
const version = document.querySelector<HTMLMetaElement>('meta[name="version"]')?.content;

async function start() {
  const registration = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
  const look = () => void registration.update().catch(() => {});
  setInterval(look, HOUR);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") look();
  });
}

// Some browsers have none in a private window, and others refuse it there.
if (version && "serviceWorker" in navigator) addEventListener("load", () => void start().catch(() => {}));

/** The last version of which this browser has all files. */
async function lastKept(): Promise<string | undefined> {
  for (const name of (await caches.keys()).toReversed()) if (await caches.match("/", { cacheName: name })) return name;
}
const keptAtStart = version && "caches" in globalThis ? lastKept().catch(() => undefined) : undefined;

/**
 * Whether another version came since this page started. One from before would not open by loading the page again: the
 * host has a newer one, and this browser has no room for it.
 */
export async function hasNewVersion(): Promise<boolean> {
  if (!keptAtStart) return false;
  const last = await lastKept();
  return last !== undefined && last !== version && last !== (await keptAtStart);
}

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

/** Whether another version waits in this browser, with all its files. */
export async function hasNewVersion(): Promise<boolean> {
  if (!version || !("caches" in globalThis)) return false;
  for (const name of (await caches.keys()).toReversed())
    if (await caches.match("/", { cacheName: name })) return name !== version;
  return false;
}

declare const self: ServiceWorkerGlobalScope;

/** Takes the place of `worker.ts` when it goes wrong. It removes everything that was kept, and then itself. */
async function end() {
  await Promise.all((await caches.keys()).map((name) => caches.delete(name)));
  await self.registration.unregister();
}

self.addEventListener("install", () => void self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(end()));

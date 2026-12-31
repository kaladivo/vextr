import { createVersions } from "./versions";

declare const self: ServiceWorkerGlobalScope;
/** `scripts/serviceWorker.ts` writes both in front of this code. */
declare const VERSION: string;
declare const FILES: readonly string[];

const versions = createVersions({
  version: VERSION,
  files: FILES,
  origin: self.location.origin,
  caches,
  fetch: (request) => fetch(request),
});

self.addEventListener("install", (event) => event.waitUntil(versions.keep().then(() => self.skipWaiting())));
self.addEventListener("activate", (event) => event.waitUntil(versions.forgetOld()));
self.addEventListener("fetch", (event) => {
  const answer = versions.answer(event.request);
  if (answer) event.respondWith(answer);
});

// Push notifications belong here: the events "push" and "notificationclick".

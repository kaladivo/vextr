import { createNotices } from "./notices";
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

const notices = createNotices({
  registration: self.registration,
  pages: () => self.clients.matchAll({ type: "window", includeUncontrolled: true }),
  openPage: (path) => self.clients.openWindow(path),
});

self.addEventListener("push", (event) => event.waitUntil(notices.show(event.data?.text() ?? "Vextr")));
self.addEventListener("notificationclick", (event) => event.waitUntil(notices.open(event.notification)));

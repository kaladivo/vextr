import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { createVersions } from "./versions";

const ORIGIN = "https://vextr.test";
const urlOf = (request: RequestInfo | URL) => new URL(request instanceof Request ? request.url : request, ORIGIN);

/** What a browser keeps, in the order in which it was opened. */
function createCaches(fetch: (request: Request) => Promise<Response>) {
  const all = new Map<string, Map<string, Response>>();
  const cacheOf = (name: string) => {
    const kept = all.get(name) ?? new Map<string, Response>();
    all.set(name, kept);
    return {
      async addAll(files: readonly string[]) {
        const answers = await Promise.all(files.map(async (file) => [file, await fetch(new Request(urlOf(file)))] as const));
        if (answers.some(([, { ok }]) => !ok)) throw new TypeError("Not found");
        for (const [file, answer] of answers) kept.set(file, answer);
      },
      put: async (file: string, answer: Response) => void kept.set(file, answer),
    };
  };
  return {
    open: async (name: string) => cacheOf(name),
    delete: async (name: string) => all.delete(name),
    keys: async () => [...all.keys()],
    async match(request: RequestInfo, { cacheName }: MultiCacheQueryOptions = {}) {
      const path = urlOf(request).pathname;
      const places = cacheName === undefined ? [...all.values()] : [all.get(cacheName)];
      return places.flatMap((kept) => kept?.get(path) ?? [])[0]?.clone();
    },
  } as unknown as CacheStorage;
}

type Network = "fine" | "slow" | "offline" | "broken";

/** A host with one version at a time, and a browser that visits it. */
function setUp() {
  let deployed = "";
  let network: Network = "fine";
  const asked: string[] = [];
  const fetch = async (request: Request) => {
    const { pathname } = new URL(request.url);
    if (!/^\/(_expo|assets)\//.test(pathname)) assert.equal(request.cache, "no-cache");
    asked.push(pathname);
    if (network === "offline") throw new TypeError("Failed to fetch");
    if (network === "slow") await sleep(50);
    if (network === "broken") return new Response("Oops", { status: 500 });
    if (/^\/(_expo|assets)\//.test(pathname) && !pathname.includes(deployed)) return new Response(null, { status: 404 });
    return new Response(pathname.includes(deployed) ? pathname : `page of ${deployed}`);
  };
  const caches = createCaches(fetch);
  const filesOf = (version: string) => [`/_expo/static/js/web/index-${version}.js`, `/assets/font.${version}.woff2`];
  return {
    caches,
    asked,
    deploy: (version: string) => {
      deployed = version;
    },
    be: (next: Network) => {
      network = next;
    },
    workerOf: (version: string) => createVersions({ version, files: filesOf(version), origin: ORIGIN, caches, fetch, patience: 20 }),
  };
}

/** Requests of other modes than these cannot be made by hand. */
const visit = (path: string) => ({ url: ORIGIN + path, mode: "navigate" }) as Request;
const textOf = async (answer: Promise<Response> | null) => (await answer)?.text();

async function start(version = "one") {
  const site = setUp();
  site.deploy(version);
  const worker = site.workerOf(version);
  await worker.keep();
  await worker.forgetOld();
  return { ...site, worker };
}

test("the page comes from the network while it answers", async () => {
  const { worker, deploy } = await start();
  deploy("two");
  assert.equal(await textOf(worker.answer(visit("/chats"))), "page of two");
});

test("the kept page opens at every address without a network, with a slow one, and with a broken host", async () => {
  const { worker, deploy, be } = await start();
  deploy("two");
  for (const network of ["offline", "slow", "broken"] as const) {
    be(network);
    assert.equal(await textOf(worker.answer(visit("/chat/1"))), "page of one");
  }
});

test("a slow page still opens when none is kept", async () => {
  const site = setUp();
  site.deploy("one");
  site.be("slow");
  assert.equal(await textOf(site.workerOf("one").answer(visit("/"))), "page of one");
});

test("files with a hash come from the browser, also those of the version before", async () => {
  const { worker, asked, deploy, workerOf, be } = await start();
  deploy("two");
  const next = workerOf("two");
  await next.keep();
  await next.forgetOld();
  asked.length = 0;
  be("offline");
  for (const version of ["one", "two"])
    assert.equal(await textOf(next.answer(new Request(`${ORIGIN}/assets/font.${version}.woff2`))), `/assets/font.${version}.woff2`);
  assert.deepEqual(asked, []);
  assert.equal(await textOf(worker.answer(visit("/"))), "page of one");
});

test("only the last version and the one before it stay", async () => {
  const { caches, deploy, workerOf } = await start();
  for (const version of ["two", "three", "two"]) {
    deploy(version);
    const worker = workerOf(version);
    await worker.keep();
    await worker.forgetOld();
  }
  assert.deepEqual(await caches.keys(), ["three", "two"]);
});

test("a version that is not complete is not kept, and the one before still opens", async () => {
  const { worker, caches, deploy, workerOf, be } = await start();
  const next = workerOf("two");
  // The host already has the next one.
  deploy("three");
  await assert.rejects(next.keep());
  deploy("two");
  be("offline");
  await assert.rejects(next.keep());
  assert.deepEqual(await caches.keys(), ["one"]);
  assert.equal(await textOf(worker.answer(visit("/"))), "page of one");
});

test("a page of another version is not kept, also when all files are there", async () => {
  const { caches, deploy } = await start();
  deploy("two");
  const mixed = createVersions({
    version: "one",
    files: [],
    origin: ORIGIN,
    caches,
    fetch: async () => new Response("page of two"),
  });
  await assert.rejects(mixed.keep(), /Another version/);
});

test("everything else goes past the worker", async () => {
  const { worker, asked } = await start();
  asked.length = 0;
  for (const url of ["https://photos.test/assets/1.bin", "https://verify.test/v1", `${ORIGIN}/share.png`, `${ORIGIN}/sw.js`, "blob:https://vextr.test/1"])
    assert.equal(worker.answer(new Request(url)), null);
  assert.deepEqual(asked, []);
});

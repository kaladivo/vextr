import { expect, test } from "bun:test";
import { DAY, subscribeWraps, unixNow } from "../../src/index";
import { until } from "./fake-relay";
import { memoryCursor, newKey, pool, relay, sources, wrapTo } from "./helpers";

const hexKeys = (count: number) => Array.from({ length: count }, (_, i) => i.toString(16).padStart(64, "0"));

test("a new key is one small request, and keys nobody wants are dropped", async () => {
  const target = relay();
  const keys = hexKeys(300);
  const cursor = memoryCursor();
  const running = pool();
  const wraps = subscribeWraps(running, sources(keys, [target.url]), { cursor, onEvent: () => {} });
  await until(() => cursor.values.size === 300);
  const sizes = () => target.requests().map((filter) => filter["#p"]?.length);
  expect(sizes()).toEqual([200, 100]);

  const more = Array.from({ length: 5 }, () => newKey().pk);
  for (let i = 1; i <= 5; i++) {
    wraps.update(sources([...keys, ...more.slice(0, i)], [target.url]));
    await until(() => cursor.values.size === 300 + i);
  }
  // From the fourth change on, two small requests become one, to give the subscriptions back. The same list again asks for nothing.
  wraps.update(sources([...keys, ...more], [target.url]));
  expect(sizes()).toEqual([200, 100, 1, 1, 1, 1, 1, 1, 1]);

  wraps.update(sources([keys[0] ?? ""], [target.url]));
  await until(() => [...target.sockets].every((socket) => socket.data.subs.size === 1));
  expect(sizes().at(-1)).toBe(1);
  wraps.stop();
  await until(() => target.sockets.size === 0);
});

test("keys that are added while old wraps load come in between, and nothing is read twice", async () => {
  const target = relay({ maxLimit: 10 });
  const limits = { maxMessageLength: 65536, maxSubscriptions: 20, maxLimit: 10 };
  const [friend, ...offers] = Array.from({ length: 13 }, () => newKey().pk);
  const old = unixNow() - 5 * DAY;
  const history = Array.from({ length: 400 }, (_, i) => wrapTo(friend ?? "", old - i));
  for (const wrap of [...history, ...offers.map((key) => wrapTo(key, old))]) target.store(wrap);
  const got: string[] = [];
  const isKnown = (id: string) => got.includes(id);
  const wraps = subscribeWraps(pool({ requestInterval: 10 }, { limitsOf: () => limits }), sources([friend ?? ""], [target.url]), {
    cursor: memoryCursor(), isKnown, onEvent: ({ id }) => got.push(id),
  });
  for (let i = 1; i <= offers.length; i++) {
    const before = got.length;
    wraps.update(sources([friend ?? "", ...offers.slice(0, i)], [target.url]));
    await until(() => target.requests().some((filter) => filter["#p"]?.includes(offers[i - 1] ?? "")) && got.length > before + 10);
  }
  expect(got.length).toBeLessThan(400);
  await until(() => got.length === 412);
  const ofFriend = target.requests().filter((filter) => filter["#p"]?.includes(friend ?? ""));
  expect(ofFriend.length).toBeLessThan(50);
});

test("chats come through although somebody follows thousands of offers", async () => {
  const target = relay();
  const [chat, ...offers] = [newKey().pk, ...hexKeys(3500)];
  const got: string[] = [];
  const problems: string[] = [];
  const onProblem = (_: string, reason: string) => problems.push(reason);
  const stored = wrapTo(chat ?? "");
  target.store(stored);
  subscribeWraps(pool(), sources([chat ?? "", ...offers], [target.url]), {
    cursor: memoryCursor(), onEvent: ({ id }) => got.push(id), onProblem,
  });
  await until(() => [...target.sockets].some((socket) => socket.data.subs.size === 4));
  const live = wrapTo(chat ?? "");
  const last = wrapTo(offers.at(-1) ?? "");
  target.store(live);
  target.store(last);
  await until(() => got.length === 3);
  expect(got).toEqual([stored.id, live.id, last.id]);
  expect(problems).toEqual([]);
});

test("more keys than a relay can take are reported, and the first ones win", async () => {
  const target = relay();
  const limits = { maxMessageLength: 1000, maxSubscriptions: 8 };
  const problems: string[] = [];
  const running = pool({}, { limitsOf: () => limits });
  const important = newKey().pk;
  const got: string[] = [];
  subscribeWraps(running, sources([important, ...hexKeys(100)], [target.url]), {
    cursor: memoryCursor(), onEvent: ({ id }) => got.push(id), onProblem: (_, reason) => problems.push(reason),
  });
  await until(() => problems.length > 0);
  expect(new Set(problems)).toEqual(new Set(["too many keys for this relay"]));
  target.store(wrapTo(important));
  await until(() => got.length === 1);
  // The place that stays free is for loading once.
  const { promise, resolve } = Promise.withResolvers<void>();
  running.subscribe({ lane: "market", live: false, requests: [{ relay: target.url, filter: { kinds: [1059] } }], onEvent: () => {}, onDone: resolve });
  await promise;
});

test("a wrap that cannot be stored comes again", async () => {
  const target = relay();
  const key = newKey();
  const wrap = wrapTo(key.pk);
  target.store(wrap);
  const cursor = memoryCursor();
  const errors: unknown[] = [];
  let isDiskFull = true;
  const got: string[] = [];
  subscribeWraps(pool({}, { onError: (error) => errors.push(error) }), sources([key.pk], [target.url]), {
    cursor,
    onEvent({ id }) {
      if (isDiskFull) throw new Error("disk full");
      got.push(id);
    },
  });
  await until(() => errors.length > 1);
  expect(cursor.values.size).toBe(0);
  isDiskFull = false;
  await until(() => cursor.values.size === 1);
  expect(got).toEqual([wrap.id]);

  isDiskFull = true;
  const live = wrapTo(key.pk);
  target.store(live);
  await until(() => errors.length > 3);
  isDiskFull = false;
  await until(() => got.length === 2);
  expect(got).toEqual([wrap.id, live.id]);
});

test("a flood for one key hides nothing from the others", async () => {
  const target = relay({ maxLimit: 3 });
  const limitsOf = () => ({ maxMessageLength: 65536, maxSubscriptions: 20, maxLimit: 3 });
  const [flooded, ...others] = Array.from({ length: 8 }, () => newKey().pk);
  const now = unixNow();
  const old = others.map((key, i) => wrapTo(key, now - 9_000 - i));
  for (const wrap of old) target.store(wrap);
  // A request gives up after 200 pages, here after 400 seconds. Four are made: for 8, 4, 2 keys and 1 key.
  const flood = wrapTo(flooded ?? "", now);
  for (let i = 0; i < 1_800; i++) {
    const id = i.toString(16).padStart(64, "0");
    target.stored.set(id, { ...flood, id, created_at: now - i });
  }
  const known = (id: string) => id.startsWith("0000");
  const got = new Set<string>();
  const cursor = memoryCursor();
  const keys = [flooded ?? "", ...others];
  const handlers = { cursor, isKnown: known, onEvent: ({ id }: { id: string }) => got.add(id) };
  const first = pool({ requestInterval: 0 }, { limitsOf });
  subscribeWraps(first, sources(keys, [target.url]), handlers);
  await until(() => got.size === others.length);
  await until(() => others.every((key) => cursor.get(target.url, key)?.missingBefore === null));
  // Progress is kept, also for the flooded key, which goes on at the next start.
  await until(() => (cursor.get(target.url, flooded ?? "")?.missingBefore ?? now) < now - 1_500);
  first.close();
  subscribeWraps(pool({ requestInterval: 0 }, { limitsOf }), sources(keys, [target.url]), handlers);
  await until(() => cursor.get(target.url, flooded ?? "")?.missingBefore === null);
});

test("a relay that sends back what I post to a key I also read is no flood", async () => {
  const target = relay({ onEvent: (socket, event) => (target.store(event), target.send(socket, "OK", event.id, true, ""), true) });
  const key = newKey().pk;
  const running = pool({ eventInterval: 0, answerTimeout: 10_000 });
  subscribeWraps(running, sources([key], [target.url]), { cursor: memoryCursor(), isKnown: () => true, onEvent: () => {} });
  const wrap = wrapTo(key);
  const copies = hexKeys(3_500).map((id) => ({ ...wrap, id }));
  const results = await Promise.all(copies.flatMap((event) => running.publish([target.url], event, { lane: "market" })));
  expect(results.filter(({ status }) => status !== "accepted")).toEqual([]);
}, 30_000);

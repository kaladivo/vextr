import { describe, expect, test } from "bun:test";
import { DAY, nobleSecp, query, subscribeInbox, subscribeWraps, unixNow, type NostrEvent } from "../../src/index";
import { signEvent } from "../../src/event";
import { until, type Socket } from "./fake-relay";
import { memoryCursor, newKey, pool, relay, sources, wrapTo } from "./helpers";

test("delivers stored and live events once across relays", async () => {
  const [a, b] = [relay(), relay()];
  const key = newKey();
  const stored = wrapTo(key.pk);
  a.store(stored);
  b.store(stored);
  const events: NostrEvent[] = [];
  const cursor = memoryCursor();
  const isKnown = (id: string) => events.some((event) => event.id === id);
  subscribeWraps(pool(), sources([key.pk], [a.url, b.url]), { cursor, isKnown, onEvent: (event) => events.push(event) });
  await until(() => cursor.values.size === 2);
  const live = wrapTo(key.pk);
  a.store(live);
  b.store(live);
  await Bun.sleep(30);
  expect(events.map(({ id }) => id)).toEqual([stored.id, live.id]);
});

test("asks for kind 1059 alone and for at most 200 keys at a time", async () => {
  const target = relay();
  const keys = Array.from({ length: 450 }, (_, i) => i.toString(16).padStart(64, "0"));
  const cursor = memoryCursor();
  subscribeWraps(pool(), sources(keys, [target.url]), { cursor, onEvent: () => {} });
  await until(() => cursor.values.size === 450);
  expect(target.requests().map((filter) => filter["#p"]?.length)).toEqual([200, 200, 50]);
  expect(target.requests().every((filter) => filter.kinds?.join() === "1059")).toBe(true);
  expect(target.connections()).toBe(1);
});

test("follows a relay's limits on message size and subscriptions", async () => {
  const target = relay();
  const limits = { maxMessageLength: 1000, maxSubscriptions: 8 };
  const keys = Array.from({ length: 100 }, (_, i) => i.toString(16).padStart(64, "0"));
  subscribeWraps(pool({}, { limitsOf: () => limits }), sources(keys, [target.url]), { cursor: memoryCursor(), onEvent: () => {} });
  await Bun.sleep(150);
  expect(target.requests().every((filter) => JSON.stringify(["REQ", "s999", filter]).length <= 1000)).toBe(true);
  const [socket] = target.sockets;
  expect(socket?.data.subs.size).toBe(4);
});

test("pages back until nothing is left, also when many events share a second", async () => {
  for (const declared of [undefined, 10]) {
    const target = relay({ maxLimit: 10 });
    const key = newKey();
    const now = unixNow();
    for (let i = 0; i < 47; i++) target.store(wrapTo(key.pk, now - Math.floor(i / 6)));
    const limits = { maxMessageLength: 65536, maxSubscriptions: 20, maxLimit: declared };
    const { events, problems } = await query(pool({}, { limitsOf: () => limits }), {
      lane: "market", relays: [target.url], filter: { kinds: [1059], "#p": [key.pk] },
    });
    expect([events.length, problems]).toEqual([47, []]);
  }
});

test("a live event during paging is not a broken answer", async () => {
  const key = newKey();
  const target = relay({ maxLimit: 5 });
  const now = unixNow();
  for (let i = 0; i < 40; i++) target.store(wrapTo(key.pk, now - 100 - i));
  const cursor = memoryCursor();
  const events = new Set<string>();
  const running = pool({ requestInterval: 10 });
  subscribeWraps(running, sources([key.pk], [target.url]), { cursor, onEvent: ({ id }) => events.add(id) });
  await until(() => events.size > 5);
  for (let i = 0; i < 25; i++) {
    target.store(wrapTo(key.pk, now));
    await Bun.sleep(2);
  }
  await until(() => cursor.values.size === 1 && events.size === 65);
  expect(target.connections()).toBe(1);
});

describe("login", () => {
  test("an inbox logs in with its own key, one connection per key, apart from the market", async () => {
    const target = relay({ gated: true });
    const [one, two] = [newKey(), newKey()];
    target.store(wrapTo(one.pk));
    target.store(wrapTo(two.pk));
    const got: string[] = [];
    const running = pool();
    for (const key of [one, two]) {
      subscribeInbox(running, key, [target.url], { cursor: memoryCursor(), onEvent: () => got.push(key.pk) });
    }
    await Promise.all(running.publish([target.url], wrapTo(newKey().pk), { lane: "discovery" }));
    await Promise.all(running.publish([target.url], wrapTo(newKey().pk), { lane: "market" }));
    await until(() => got.length === 2);
    expect(got.toSorted()).toEqual([one.pk, two.pk].toSorted());
    expect(target.connections()).toBe(4);
    const inboxSockets = new Set(target.log.flatMap(({ socket, message }) => (message[0] === "AUTH" ? [socket] : [])));
    expect(inboxSockets.size).toBe(2);
    expect(target.log.some(({ socket, message }) => message[0] === "EVENT" && inboxSockets.has(socket))).toBe(false);
    expect(running.status().filter(({ authenticated }) => authenticated).map(({ lane }) => lane)).toEqual(["inbox", "inbox"]);
  });

  test("logs in again after a reconnect", async () => {
    const target = relay({ gated: true });
    const key = newKey();
    const got: string[] = [];
    subscribeInbox(pool(), key, [target.url], { cursor: memoryCursor(), onEvent: ({ id }) => got.push(id) });
    await until(() => [...target.sockets].some((socket) => socket.data.subs.size > 0));
    target.dropAll();
    await until(() => target.sockets.size === 1 && [...target.sockets].some((socket) => socket.data.subs.size > 0));
    target.store(wrapTo(key.pk));
    await until(() => got.length === 1);
  });

  test("a market connection never logs in to read", async () => {
    const target = relay({ gated: true });
    const problems: string[] = [];
    const running = pool();
    subscribeWraps(running, sources([newKey().pk], [target.url]), {
      cursor: memoryCursor(), onEvent: () => {}, onProblem: (_, reason) => problems.push(reason),
    });
    await until(() => problems.length === 1);
    expect(problems[0]).toContain("auth-required");
    expect(target.log.some(({ message }) => message[0] === "AUTH")).toBe(false);
  });
});

describe("reconnect", () => {
  test("starts two days before the last contact and misses nothing", async () => {
    const target = relay();
    const key = newKey();
    const got = new Set<string>();
    const cursor = memoryCursor();
    subscribeWraps(pool(), sources([key.pk], [target.url]), { cursor, onEvent: ({ id }) => got.add(id) });
    await until(() => cursor.values.size === 1);
    await target.stop();
    const missed = wrapTo(key.pk, unixNow() - 2 * DAY);
    target.stored.set(missed.id, missed);
    target.restart();
    await until(() => got.has(missed.id));
    const since = target.requests().at(-1)?.since ?? 0;
    expect(Math.abs(unixNow() - since - 2 * DAY - 3600)).toBeLessThan(3);
  });

  test("goes on with the page where the connection broke", async () => {
    const target = relay({ maxLimit: 10 });
    const key = newKey();
    const old = unixNow() - 5 * DAY;
    for (let i = 0; i < 100; i++) target.store(wrapTo(key.pk, old - i));
    const got = new Set<string>();
    const isKnown = (id: string) => got.has(id);
    const cursor = memoryCursor();
    subscribeWraps(pool({ requestInterval: 5 }), sources([key.pk], [target.url]), { cursor, isKnown, onEvent: ({ id }) => got.add(id) });
    await until(() => got.size > 60);
    target.dropAll();
    await until(() => cursor.values.size === 1);
    expect(got.size).toBe(100);
    expect(target.requests().filter(({ until: before }) => before === undefined || before > old - 40).length).toBeLessThan(8);
  });

  test("a silent dead connection is noticed", async () => {
    let deaf = false;
    const target = relay({ onReq: () => deaf });
    const running = pool({ heartbeat: 50, answerTimeout: 50 });
    const cursor = memoryCursor();
    subscribeWraps(running, sources([newKey().pk], [target.url]), { cursor, onEvent: () => {} });
    await until(() => cursor.values.size === 1);
    deaf = true;
    await until(() => target.connections() === 2);
    expect(running.status()[0]?.lastError).toBe("no answer");
    deaf = false;
    await until(() => running.status()[0]?.synced === true);
  });

  test("pause closes sockets, resume continues", async () => {
    const target = relay();
    const key = newKey();
    const got: string[] = [];
    const running = pool();
    const cursor = memoryCursor();
    subscribeWraps(running, sources([key.pk], [target.url]), { cursor, onEvent: ({ id }) => got.push(id) });
    await until(() => cursor.values.size === 1);
    running.pause();
    await until(() => target.sockets.size === 0);
    const sent = running.publish([target.url], wrapTo(newKey().pk), { lane: "market" });
    target.store(wrapTo(key.pk));
    await Bun.sleep(50);
    expect(target.connections()).toBe(1);
    expect(running.status()[0]).toMatchObject({ state: "paused", queued: 1 });
    running.resume();
    await until(() => got.length === 1);
    expect((await sent[0])?.status).toBe("accepted");
  });
});

test("a closed subscription is retried, with the wait the relay asks for", async () => {
  let closes = 0;
  const target = relay({
    onReq: (socket, id) => {
      if (closes++ > 0) return false;
      target.send(socket, "CLOSED", id, "rate-limited: slow down", "150");
      return true;
    },
  });
  const started = Date.now();
  const cursor = memoryCursor();
  subscribeWraps(pool(), sources([newKey().pk], [target.url]), { cursor, onEvent: () => {} });
  await until(() => cursor.values.size === 1);
  expect(Date.now() - started).toBeGreaterThanOrEqual(150);
});

test("a query ends and names the relays that failed", async () => {
  const good = relay();
  const event = wrapTo(newKey().pk);
  good.store(event);
  const silent = relay({ onReq: () => true });
  const dead = relay();
  await dead.stop();
  const result = await query(pool(), { lane: "discovery", relays: [good.url, silent.url, dead.url], filter: { kinds: [1059] } });
  expect(result.events).toEqual([event]);
  expect(result.problems.map(({ relay: url }) => url).toSorted()).toEqual([silent.url, dead.url].toSorted());
  const hurried = await query(pool({ answerTimeout: 60_000 }), { lane: "discovery", relays: [good.url, silent.url], filter: { kinds: [1059] }, patience: 50 });
  expect(hurried.events).toEqual(result.events);
  expect(hurried.problems).toEqual([{ relay: silent.url, reason: "too slow" }]);
  const unanswered = await query(pool({ answerTimeout: 60_000 }), { lane: "discovery", relays: [silent.url], filter: { kinds: [1059] }, patience: 50, timeout: 100 });
  expect(unanswered).toEqual({ events: [], problems: [{ relay: silent.url, reason: "too slow" }] });
  expect((await query(pool(), { lane: "market", relays: [good.url], filter: { "#p": [] } })).events).toEqual([]);
  expect((await query(pool(), { lane: "market", relays: [], filter: {} })).events).toEqual([]);
});

test("idle connections close and leave no timers that reconnect", async () => {
  const target = relay();
  const running = pool();
  await query(running, { lane: "market", relays: [target.url], filter: { kinds: [1] } });
  await until(() => target.sockets.size === 0);
  expect(running.status()[0]?.state).toBe("idle");
  await Bun.sleep(150);
  expect(target.connections()).toBe(1);
});

const raw = (socket: Socket, text: string | Uint8Array) => void socket.send(text);

const hostile = (reply: (socket: Socket, id: string) => void) =>
  relay({
    onReq: (socket, id) => {
      reply(socket, id);
      return true;
    },
  });

describe("a hostile relay", () => {
  const key = newKey();
  const cases: Record<string, (socket: Socket, id: string) => void> = {
    garbage: (socket) => {
      for (let i = 0; i < 30; i++) raw(socket, ["{", "[1]", "\u0000", "[]", '["EVENT"]'][i % 5] ?? "");
    },
    "binary frames": (socket) => {
      for (let i = 0; i < 30; i++) raw(socket, new Uint8Array(10));
    },
    "huge frames": (socket) => {
      for (let i = 0; i < 100; i++) raw(socket, "x".repeat(390_000));
    },
    "events that were not asked for": (socket, id) => {
      for (let i = 0; i < 25; i++) raw(socket, JSON.stringify(["EVENT", id, wrapTo(newKey().pk)]));
    },
    "forged signatures": (socket, id) => {
      for (let i = 0; i < 25; i++) raw(socket, JSON.stringify(["EVENT", id, { ...wrapTo(key.pk), sig: "0".repeat(128) }]));
    },
    "more events than the limit": (socket, id) => {
      const event = JSON.stringify(["EVENT", id, wrapTo(key.pk)]);
      for (let i = 0; i < 400; i++) raw(socket, event);
    },
  };
  for (const [name, reply] of Object.entries(cases)) {
    test(`${name}: is left alone, others keep working`, async () => {
      const bad = hostile(reply);
      const good = relay();
      const real = wrapTo(key.pk);
      good.store(real);
      const got: string[] = [];
      const running = pool();
      subscribeWraps(running, sources([key.pk], [bad.url, good.url]), { cursor: memoryCursor(), onEvent: ({ id }) => got.push(id) });
      await until(() => got.includes(real.id));
      await until(() => running.status().some((status) => status.relay === bad.url && status.state === "waiting"));
      const [status] = running.status().filter(({ relay: url }) => url === bad.url);
      expect((status?.retryAt ?? 0) - Date.now()).toBeGreaterThan(4_000);
      const [sent] = running.publish([bad.url], wrapTo(key.pk), { lane: "market" });
      expect((await sent)?.status).toBe("failed");
      expect(bad.connections()).toBe(1);
    });
  }

  test("a query to it ends at once", async () => {
    const bad = hostile((socket) => {
      for (let i = 0; i < 30; i++) raw(socket, "{");
    });
    const running = pool();
    const options = { lane: "market", relays: [bad.url], filter: { kinds: [1] } } as const;
    const reasons = ["sent too many broken messages"];
    expect((await query(running, options)).problems.map(({ reason }) => reason)).toEqual(reasons);
    expect((await query(running, options)).problems.map(({ reason }) => reason)).toEqual(reasons);
    expect(bad.connections()).toBe(1);
  });

  test("a forged copy does not hide the real event", async () => {
    const real = wrapTo(key.pk);
    const bad = hostile((socket, id) => {
      raw(socket, JSON.stringify(["EVENT", id, { ...real, sig: "0".repeat(128) }]));
      raw(socket, JSON.stringify(["EVENT", id, { ...real, content: "other" }]));
      raw(socket, JSON.stringify(["EOSE", id]));
    });
    const good = relay();
    const got: NostrEvent[] = [];
    const cursor = memoryCursor();
    subscribeWraps(pool(), sources([key.pk], [bad.url, good.url]), { cursor, onEvent: (event) => got.push(event) });
    await until(() => cursor.values.size === 2);
    good.store(real);
    await until(() => got.length === 1);
    expect(got).toEqual([real]);
  });

  test("endless paging stops", async () => {
    let at = unixNow();
    const bad = relay({
      onReq: (socket, id) => {
        for (let i = 0; i < 3; i++) raw(socket, JSON.stringify(["EVENT", id, signEvent(nobleSecp, { kind: 1059, created_at: at--, tags: [["p", key.pk]], content: "" }, key)]));
        raw(socket, JSON.stringify(["EOSE", id]));
        return true;
      },
    });
    const { problems } = await query(pool({ requestInterval: 0 }), { lane: "market", relays: [bad.url], filter: { kinds: [1059], "#p": [key.pk] } });
    expect(problems.map(({ reason }) => reason)).toEqual(["too many events"]);
  });
});

test("an error in a callback is reported and stops nothing", async () => {
  const target = relay();
  const key = newKey();
  const errors: unknown[] = [];
  let calls = 0;
  const running = pool({}, { onError: (error) => errors.push(error) });
  const cursor = memoryCursor();
  subscribeWraps(running, sources([key.pk], [target.url]), {
    cursor,
    onEvent() {
      calls += 1;
      throw new Error("app bug");
    },
  });
  await until(() => cursor.values.size === 1);
  target.store(wrapTo(key.pk));
  target.store(wrapTo(key.pk));
  await until(() => calls === 2);
  expect(errors.length).toBe(2);
});

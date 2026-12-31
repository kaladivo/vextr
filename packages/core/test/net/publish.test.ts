import { expect, test } from "bun:test";
import { nobleSecp, parseRelayUrl, probeRelay } from "../../src/index";
import { signEvent } from "../../src/event";
import { until } from "./fake-relay";
import { newKey, pool, relay, wrapTo } from "./helpers";

const someone = newKey().pk;

test("reports a result per relay", async () => {
  const good = relay();
  const strict = relay({ onEvent: (socket, event) => (strict.send(socket, "OK", event.id, false, "blocked: no"), true) });
  const dead = relay();
  await dead.stop();
  const event = wrapTo(someone);
  const results = await Promise.all(pool().publish([good.url, strict.url, dead.url], event, { lane: "market" }));
  expect(results).toEqual([
    { relay: good.url, status: "accepted", reason: "" },
    { relay: strict.url, status: "rejected", reason: "blocked: no" },
    { relay: dead.url, status: "failed", reason: expect.any(String) },
  ]);
  expect((await pool().publish([good.url], event, { lane: "market" })[0])?.status).toBe("accepted");
});

test("paces events per relay across connections", async () => {
  const target = relay();
  const running = pool({ eventInterval: 20 });
  const started = Date.now();
  const sent = Array.from({ length: 20 }, (_, i) =>
    running.publish([target.url], wrapTo(someone), { lane: i % 2 ? "market" : "discovery" }),
  );
  expect((await Promise.all(sent.flat())).every(({ status }) => status === "accepted")).toBe(true);
  expect(Date.now() - started).toBeGreaterThanOrEqual(19 * 20 - 5);
});

test("an urgent message overtakes a long queue", async () => {
  const target = relay();
  const running = pool({ eventInterval: 10 });
  for (let i = 0; i < 50; i++) void running.publish([target.url], wrapTo(someone), { lane: "market" });
  const urgent = wrapTo(someone);
  await Promise.all(running.publish([target.url], urgent, { lane: "market", urgent: true }));
  expect(target.stored.size).toBeLessThan(10);
});

test("waits and repeats after a rate limit", async () => {
  const times: number[] = [];
  const target = relay({
    onEvent: (socket, event) => {
      times.push(Date.now());
      if (times.length > 3) return false;
      target.send(socket, "OK", event.id, false, "rate-limited: slow down", "100");
      return true;
    },
  });
  const results = await Promise.all(Array.from({ length: 5 }, () => pool({ eventInterval: 1 })).slice(0, 1).flatMap((running) =>
    Array.from({ length: 5 }, () => running.publish([target.url], wrapTo(someone), { lane: "market" })).flat()));
  expect(results.every(({ status }) => status === "accepted")).toBe(true);
  expect((times.at(-1) ?? 0) - (times[0] ?? 0)).toBeGreaterThanOrEqual(100);
});

test("a relay that has a newer version needs no older one", async () => {
  const target = relay();
  const author = newKey();
  const version = (time: number) => signEvent(nobleSecp, { kind: 31599, created_at: time, tags: [["d", "x"]], content: "" }, author);
  target.store(version(2));
  const [result] = await Promise.all(pool().publish([target.url], version(1), { lane: "market" }));
  expect(result).toMatchObject({ status: "accepted", reason: "replaced: have newer event" });
});

test("gives up on an endless rate limit", async () => {
  const target = relay({ onEvent: (socket, event) => (target.send(socket, "OK", event.id, false, "rate-limited: no"), true) });
  const [result] = await Promise.all(pool().publish([target.url], wrapTo(someone), { lane: "market" }));
  expect(result?.status).toBe("failed");
});

test("sends again when the connection drops or the answer never comes", async () => {
  let seen = 0;
  const target = relay({
    onEvent: (socket) => {
      seen += 1;
      if (seen === 1) socket.terminate();
      return seen <= 2;
    },
  });
  const [result] = await Promise.all(pool().publish([target.url], wrapTo(someone), { lane: "market" }));
  expect(result?.status).toBe("accepted");
  expect(seen).toBe(3);
});

test("logs in with a throwaway key when a relay wants that before storing", async () => {
  const target = relay({
    onEvent: (socket, event) => {
      if (socket.data.authed) return false;
      target.send(socket, "OK", event.id, false, "auth-required: who are you");
      target.send(socket, "AUTH", socket.data.challenge);
      return true;
    },
  });
  const author = newKey();
  const event = signEvent(nobleSecp, { kind: 1, created_at: 1, tags: [], content: "x" }, author);
  const results = await Promise.all([event, wrapTo(someone), wrapTo(someone)].flatMap((item) => pool().publish([target.url], item, { lane: "discovery" })));
  expect(results.map(({ status }) => status)).toEqual(["accepted", "accepted", "accepted"]);
  expect([...target.sockets].every((socket) => socket.data.authed !== author.pk)).toBe(true);
});

test("refuses what the relay cannot take, and everything after close", async () => {
  const target = relay();
  const small = pool({}, { limitsOf: () => ({ maxMessageLength: 200, maxSubscriptions: 5 }) });
  expect((await small.publish([target.url], wrapTo(someone), { lane: "market" })[0])?.status).toBe("rejected");
  const running = pool({ eventInterval: 1000 });
  const waiting = Array.from({ length: 5 }, () => running.publish([target.url], wrapTo(someone), { lane: "market" })[0]);
  await waiting[0];
  running.close();
  expect((await Promise.all(waiting)).map((result) => result?.status)).toEqual(["accepted", "failed", "failed", "failed", "failed"]);
  expect((await running.publish([target.url], wrapTo(someone), { lane: "market" })[0])?.reason).toBe("closed");
  await until(() => target.sockets.size === 0);
});

test("a stranger's list of relays cannot open endless connections", async () => {
  const running = pool();
  const urls = Array.from({ length: 80 }, (_, i) => parseRelayUrl(`ws://127.0.0.1:${40000 + i}`) ?? "");
  const results = await Promise.all(running.publish(urls, wrapTo(someone), { lane: "market" }));
  expect(running.status().length).toBe(64);
  expect(results.filter(({ reason }) => reason === "too many relays").length).toBe(16);
  const [late] = running.publish(["ws://127.0.0.1:39999"], wrapTo(someone), { lane: "market" });
  expect((await late)?.reason).not.toBe("too many relays");
});

test("status tells the settings screen what happens", async () => {
  const target = relay();
  const running = pool();
  const states: (string | undefined)[] = [];
  running.onStatus(([status]) => states.push(status?.state));
  await Promise.all(running.publish([target.url], wrapTo(someone), { lane: "market" }));
  await until(() => states.at(-1) === "idle");
  expect(states).toContain("connected");
});

test("probe tells open, gated and unusable relays apart", async () => {
  const info = { name: "x", supported_nips: [40], limitation: { max_limit: 100, max_message_length: 5000, max_subscriptions: 7 } };
  const open = relay({ info });
  const gated = relay({ gated: true, recipientDeletes: true });
  const [forever, wordless] = [relay({ info: { name: "x" } }), relay({ info: "<html>" })];
  const closed = relay({ onEvent: (socket, event) => (closed.send(socket, "OK", event.id, false, "blocked: kind"), true) });
  const silent = relay({ onReq: () => true });
  const dead = relay();
  await dead.stop();
  const probes = await Promise.all([open, gated, forever, wordless, closed, silent, dead].map(({ url }) => probeRelay(nobleSecp, url, 300)));
  expect(probes).toMatchObject([
    { usable: true, access: "open", recipientCanDelete: false, limits: { maxLimit: 100, maxSubscriptions: 7 } },
    { usable: true, access: "gated", recipientCanDelete: true, limits: { maxSubscriptions: 20 } },
    { usable: false, reason: "keeps messages forever" },
    { usable: false, info: null },
    { usable: false, reason: "blocked: kind" },
    { usable: false, reason: "no answer in time" },
    { usable: false },
  ]);
  expect(open.stored.size + gated.stored.size).toBe(0);
  await until(() => open.sockets.size + gated.sockets.size + closed.sockets.size + silent.sockets.size === 0);
});

test("a relay does not get an event that nobody wants any more", async () => {
  const [first, second] = [relay(), relay()];
  const running = pool();
  const wanted = new Set<string>([first.url]);
  const results = await Promise.all(
    running.publish([first.url, second.url], wrapTo(someone), { lane: "market", isWanted: (url) => wanted.has(url) }),
  );
  expect(results.map(({ status }) => status)).toEqual(["accepted", "rejected"]);
  expect([first.stored.size, second.stored.size]).toEqual([1, 0]);
});

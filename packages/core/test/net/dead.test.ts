import { expect, test } from "bun:test";
import { nobleSecp, parseRelayUrl, query, subscribeInbox, subscribeWraps, unixNow, type NostrEvent } from "../../src/index";
import { signEvent } from "../../src/event";
import { until } from "./fake-relay";
import { memoryCursor, newKey, pool, relay, sources, wrapTo } from "./helpers";

const someone = newKey().pk;
const market = { lane: "market" } as const;

test("a dead relay fails fast and holds nobody up", async () => {
  const good = relay();
  const dead = relay();
  await dead.stop();
  const running = pool({ retryBase: 500, retryMax: 60_000 });
  const started = Date.now();
  const [first] = running.publish([dead.url], wrapTo(someone), market);
  // The user waits for this one, so it does not sit out the delay.
  const [urgent] = running.publish([dead.url], wrapTo(someone), { ...market, urgent: true });
  expect((await first)?.status).toBe("failed");
  expect((await urgent)?.status).toBe("failed");
  for (let i = 0; i < 20; i++) {
    const [fine, failed] = await Promise.all(running.publish([good.url, dead.url], wrapTo(someone), market));
    expect([fine?.status, failed?.status]).toEqual(["accepted", "failed"]);
  }
  const { problems } = await query(running, { lane: "market", relays: [good.url, dead.url], filter: { kinds: [1059] } });
  expect(problems.map(({ relay: url }) => url)).toEqual([dead.url]);
  expect(Date.now() - started).toBeLessThan(4_000);

  // It works again after the wait, or at once when the app comes to the foreground.
  dead.restart();
  running.pause();
  running.resume();
  expect((await running.publish([dead.url], wrapTo(someone), market)[0])?.status).toBe("accepted");
});

test("wraps are built when they are sent, and again when they got old", async () => {
  const target = relay();
  await target.stop();
  const clock = Date.now;
  const running = pool({ retryBase: 150, retryMax: 150 });
  const built: NostrEvent[] = [];
  const build = () => {
    const wrap = wrapTo(someone);
    built.push(wrap);
    return wrap;
  };
  const sent = running.publish([target.url], build, market);
  await Bun.sleep(30);
  expect(built).toEqual([]);
  target.restart();
  expect((await sent[0])?.status).toBe("accepted");
  expect(built.length).toBe(1);

  // Both relays get the same event, unless one takes it much later.
  let dropped = 0;
  const slow = relay({
    onEvent: (socket) => {
      if (dropped++ > 0) return false;
      Date.now = () => clock() + 3_600_000;
      socket.terminate();
      return true;
    },
  });
  try {
    const results = await Promise.all(running.publish([target.url, slow.url], build, market));
    expect(results.map(({ status }) => status)).toEqual(["accepted", "accepted"]);
    expect(built.length).toBe(3);
  } finally {
    Date.now = clock;
  }
  expect((await running.publish([target.url], () => { throw new Error("app bug"); }, market)[0])?.status).toBe("rejected");
});

test("a clock that is set back delays nothing", async () => {
  const target = relay();
  const running = pool();
  await Promise.all(running.publish([target.url], wrapTo(someone), market));
  const clock = Date.now;
  Date.now = () => clock() - 7_200_000;
  try {
    const started = performance.now();
    const cursor = memoryCursor();
    subscribeWraps(running, sources([someone], [target.url]), { cursor, onEvent: () => {} });
    expect((await running.publish([target.url], wrapTo(someone), market)[0])?.status).toBe("accepted");
    while (cursor.values.size === 0 && performance.now() - started < 2_000) await Bun.sleep(5);
    expect(cursor.values.size).toBe(1);
  } finally {
    Date.now = clock;
  }
});

test("a lost answer to the login is not a refusal", async () => {
  let logins = 0;
  const target = relay({ gated: true, onAuth: () => logins++ === 0 });
  const key = newKey();
  const got: string[] = [];
  subscribeInbox(pool({ answerTimeout: 100 }), key, [target.url], { cursor: memoryCursor(), onEvent: ({ id }) => got.push(id) });
  target.store(wrapTo(key.pk));
  await until(() => got.length === 1);
  expect([logins, target.connections()]).toEqual([2, 2]);
});

test("a refused subscription is asked for again after a while", async () => {
  let asked = 0;
  const target = relay({
    onReq: (socket, id) => {
      asked += 1;
      if (asked > 1) return false;
      target.send(socket, "CLOSED", id, "blocked: maintenance");
      return true;
    },
  });
  const cursor = memoryCursor();
  const problems: string[] = [];
  subscribeWraps(pool({ hostileDelay: 100 }), sources([someone], [target.url]), {
    cursor,
    onEvent: () => {},
    onProblem: (_, reason) => problems.push(reason),
  });
  await until(() => cursor.values.size === 1);
  expect(problems).toEqual(["blocked: maintenance"]);
});

test("the discovery event of a key travels on the connection of that key", async () => {
  const target = relay({ gated: true });
  const key = newKey();
  const running = pool();
  const cursor = memoryCursor();
  subscribeInbox(running, key, [target.url], { cursor, onEvent: () => {} });
  await until(() => cursor.values.size === 1);
  const event = signEvent(nobleSecp, { kind: 31599, created_at: unixNow(), tags: [["d", "x"]], content: "" }, key);
  const [result] = await Promise.all(running.publish([target.url], event, { lane: { inbox: key } }));
  expect(result?.status).toBe("accepted");
  expect(target.connections()).toBe(1);
});

test("relays named by others get only some of the places", async () => {
  const own = relay();
  const foreign = Array.from({ length: 80 }, (_, i) => parseRelayUrl(`ws://127.0.0.1:${40000 + i}`) ?? "");
  const running = pool({}, { isOwnRelay: (url) => url === own.url });
  const problems = new Set<string>();
  const cursor = memoryCursor();
  const handlers = { cursor, onEvent: () => {}, onProblem: (url: string, reason: string) => reason === "too many relays" && problems.add(url) };
  const strangers = subscribeWraps(running, sources([someone], foreign), handlers);
  await until(() => problems.size === 56);
  subscribeWraps(running, sources([someone], [own.url]), handlers);
  const key = newKey();
  subscribeInbox(running, key, [own.url], handlers);
  await until(() => cursor.values.size === 2);
  expect((await running.publish([own.url], wrapTo(someone), { lane: "discovery" })[0])?.status).toBe("accepted");
  expect(problems.has(own.url)).toBe(false);

  // A relay that found no place gets one when another is free.
  const late = relay();
  const waiting = subscribeWraps(running, sources([someone], [late.url]), handlers);
  await until(() => problems.has(late.url));
  strangers.stop();
  await until(() => cursor.get(late.url, someone) !== undefined);
  waiting.stop();
});

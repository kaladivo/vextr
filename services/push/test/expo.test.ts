import { afterAll, beforeEach, expect, test } from "bun:test";
import { ConfigError, DAY } from "@vextr/server-kit";
import { newKey, TestServer } from "@vextr/server-kit/testing";
import { registerWake } from "@vextr/service-client";
import { createPush } from "../src/index";
import { loadConfig } from "../src/config";
import { startRelay, until } from "./fakeRelay";

const TOKEN = "ExponentPushToken[AbC-123_xyz]";
const address = `expo:${TOKEN}/a1b2`;
const bytes = (text: string) => new TextEncoder().encode(text);

const asked: { authorization: string | null; messages: unknown }[] = [];
let answer: () => Response | Promise<Response>;
beforeEach(() => {
  asked.length = 0;
  answer = () => Response.json({ data: [{ status: "ok", id: "1" }] });
});
/** Stands in for exp.host. */
const expo = Bun.serve({
  port: 0,
  async fetch(request) {
    asked.push({ authorization: request.headers.get("Authorization"), messages: await request.json() });
    return answer();
  },
});
afterAll(() => expo.stop(true));

async function startPush(change: { accessToken?: string; showsText?: boolean } = {}) {
  const relay = startRelay();
  const service = createPush(async () => {
    throw new Error("This is no web address");
  });
  const server = new TestServer(service, { DOMAIN: "push.test", RELAY: "wss://relay.test" }, (config) =>
    Object.assign(config, { relay: relay.url, pause: 0.1, expo: { ...config.expo, server: expo.url.href, ...change } }),
  );
  await until(() => relay.asked.length > 0);
  const key = newKey();
  return {
    server,
    register: (letter: string | null, { url = address, isNow = false } = {}) =>
      registerWake(
        { domain: "push.test", fetch: server.fetchFrom() },
        { url, letter: letter === null ? null : bytes(letter), isNow },
        key,
        server.now(),
      ),
    async receive() {
      relay.receive(key.pubkey);
      await Bun.sleep(50);
    },
  };
}

const message = { to: TOKEN, data: { wake: "a1b2" }, ttl: DAY };
const silent = { ...message, contentAvailable: true, priority: "normal" };

test.each([
  ["android", { ...message, priority: "high" }],
  ["ios", silent],
  ["ios:cs", silent],
])("for %p Expo gets a push without a text", async (letter, expected) => {
  const push = await startPush();
  await push.register(letter);
  expect(asked).toEqual([]);
  await push.receive();
  expect(asked).toEqual([{ authorization: null, messages: [expected] }]);
});

test("an iPhone gets the fixed text only when the operator turns it on, and only for chats", async () => {
  const push = await startPush({ showsText: true });
  await push.register("ios");
  await push.receive();
  await push.register("ios:cs");
  await until(() => asked.length === 1);
  await Bun.sleep(100);
  await push.receive();
  const text = { ...message, contentAvailable: true, priority: "high", title: "V aplikaci Vextr je něco nového", collapseId: "chats" };
  expect(asked.map(({ messages }) => messages)).toEqual([[silent], [text]]);
});

test("the access token goes along", async () => {
  const push = await startPush({ accessToken: "secret" });
  await push.register("android");
  await push.receive();
  expect(asked[0]?.authorization).toBe("Bearer secret");
});

test("a phone can ask for a push right now", async () => {
  const push = await startPush();
  // Expo may be slow, but no stranger chose its server, so the address rests no longer for that.
  answer = async () => {
    await Bun.sleep(50);
    return Response.json({ data: [{ status: "ok" }] });
  };
  await push.register("android", { isNow: true });
  await push.register("android", { isNow: true });
  await until(() => asked.length === 2);
});

test("a phone that is gone is forgotten, and after another error it is not", async () => {
  const push = await startPush();
  await push.register("android");
  const refuse = (error: string) => () => Response.json({ data: [{ status: "error", message: TOKEN, details: { error } }] });
  for (const next of [() => new Response(null, { status: 503 }), refuse("InvalidCredentials"), refuse("DeviceNotRegistered")]) {
    answer = next;
    await push.receive();
    await Bun.sleep(100);
  }
  await push.receive();
  expect(asked).toHaveLength(3);
  await push.server.restart();
  const logs = push.server.logs.join("");
  expect(logs).toContain('"push 503":1,"push InvalidCredentials":1,"push DeviceNotRegistered":1');
  for (const text of [logs, push.server.written()]) expect(text).not.toContain("PushToken");
});

test.each([
  ["expo:ExponentPushToken[a]", "android"],
  ["expo:ExponentPushToken[a]/", "android"],
  ["expo:ExponentPushToken[a]/b/c", "android"],
  ["expo:a/b", "android"],
  [address, "wake"],
  [address, "ios:de"],
  [address, "Buy now"],
])("%p with the letter %p is refused", async (url, letter) => {
  const push = await startPush();
  await expect(push.register(letter, { url })).rejects.toMatchObject({ code: "invalid_request" });
});

test("the settings", () => {
  const env = { DOMAIN: "push.test", RELAY: "wss://relay.test", STATE_DIRECTORY: "/tmp", SEED_FILE: "" };
  expect(() => loadConfig({ ...env, IPHONE_TEXT: "yes" })).toThrow(ConfigError);
});

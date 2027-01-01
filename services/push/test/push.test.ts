import { beforeAll, expect, test } from "bun:test";
import { randomBytes } from "@noble/hashes/utils.js";
import { DAY } from "@vextr/server-kit";
import { errorOf, newKey, postTo, TestServer } from "@vextr/server-kit/testing";
import { fetchVapidKey, registerWake, type Signer } from "@vextr/service-client";
import { authorizationHeader } from "@vextr/service-client/wire";
import { createPush, type PushConfig } from "../src/index";
import { startRelay, until } from "./fakeRelay";

const PAUSE = 0.5;
/** Milliseconds until a server that never answers is given up. */
const SILENCE = 200;
const letter = randomBytes(107);
const addressOf = (name: string): string => `https://push.example.net/${name}`;

async function startPush(change: Partial<PushConfig> = {}) {
  const relay = startRelay();
  const posted: { url: string; letter: Uint8Array; authorization: string }[] = [];
  const answers = new Map<string, number>();
  const service = createPush(async (url, sent, authorization) => {
    posted.push({ url, letter: new Uint8Array(sent), authorization });
    if (url.includes("silent")) {
      await Bun.sleep(SILENCE);
      throw new Error("no answer");
    }
    return answers.get(url) ?? 201;
  });
  const env = { DOMAIN: "push.test", RELAY: "wss://relay.test" };
  const server = new TestServer(service, env, (config) =>
    Object.assign(config, { relay: relay.url, pause: PAUSE }, change),
  );
  const address = { domain: "push.test", fetch: server.fetchFrom() };
  const isConnected = () => until(() => relay.asked.length > 0);
  await isConnected();
  return {
    relay,
    posted,
    answers,
    server,
    address,
    register: (key: Signer, name: string, sealed: Uint8Array | null = letter, now = server.now()) =>
      registerWake(address, { url: addressOf(name), letter: sealed }, key, now),
    /** Something arrives for `key`, and the service had the time to post. */
    async receive({ pubkey }: Signer) {
      relay.receive(pubkey);
      await Bun.sleep(50);
    },
    pushesTo: (name: string) => posted.filter(({ url }) => url === addressOf(name)).length,
    async restart() {
      relay.asked.length = 0;
      await server.restart();
      await isConnected();
    },
  };
}

let push: Awaited<ReturnType<typeof startPush>>;
beforeAll(async () => {
  push = await startPush();
});

test("one push at once, and one more for everything that comes in the pause", async () => {
  const key = newKey();
  await push.register(key, "a");
  await push.receive(newKey());
  expect(push.pushesTo("a")).toBe(0);
  for (let wrap = 0; wrap < 3; wrap++) await push.receive(key);
  expect(push.pushesTo("a")).toBe(1);
  expect(push.posted.at(-1)?.letter).toEqual(letter);
  await Bun.sleep(PAUSE * 1000);
  expect(push.pushesTo("a")).toBe(2);
  await Bun.sleep(PAUSE * 1000 + 100);
  expect(push.pushesTo("a")).toBe(2);
});

test("the relay is asked for everything and never for a key", () => {
  expect(new Set(push.relay.asked.map((question) => question.replace(/\d{10}/, "tomorrow")))).toEqual(
    new Set(['["REQ","wraps",{"kinds":[1059],"limit":0},{"kinds":[1059],"since":tomorrow}]']),
  );
});

test("each push is signed with the key that browsers get", async () => {
  const key = newKey();
  await push.register(key, "signed");
  await push.receive(key);
  const publicKey = await fetchVapidKey(push.address);
  expect(Buffer.from(publicKey, "base64url")).toHaveLength(65);
  expect(push.posted.at(-1)?.authorization).toEndWith(`, k=${publicKey}`);
  await push.restart();
  expect(await fetchVapidKey(push.address)).toBe(publicKey);
});

test("each key of an address has its own letter, and a new one replaces the old one", async () => {
  const [one, other] = [newKey(), newKey()];
  await push.register(one, "shared", Uint8Array.of(1));
  await push.register(other, "shared", Uint8Array.of(2));
  await push.receive(one);
  await push.receive(other);
  await push.register(other, "shared", Uint8Array.of(3));
  await Bun.sleep(PAUSE * 1000);
  const letters = push.posted.filter(({ url }) => url === addressOf("shared"));
  expect(letters.map((post) => post.letter[0])).toEqual([1, 3]);
});

test("null ends it, also for the push that waits for the end of the pause", async () => {
  const key = newKey();
  await push.register(key, "ended");
  await push.receive(key);
  await push.receive(key);
  await push.register(key, "ended", null);
  await Bun.sleep(PAUSE * 1000);
  await push.receive(key);
  expect(push.pushesTo("ended")).toBe(1);
});

test.each([404, 410])("an address that answers %i is deleted, for all keys", async (status) => {
  const keys = [newKey(), newKey()] as const;
  const name = `gone${status}`;
  for (const key of keys) await push.register(key, name);
  push.answers.set(addressOf(name), status);
  await push.receive(keys[0]);
  await Bun.sleep(PAUSE * 1000);
  for (const key of keys) await push.receive(key);
  expect(push.pushesTo(name)).toBe(1);
});

test("other failures keep the address and are not repeated", async () => {
  const key = newKey();
  await push.register(key, "failing");
  push.answers.set(addressOf("failing"), 503);
  await push.receive(key);
  await Bun.sleep(PAUSE * 1000 + 100);
  expect(push.pushesTo("failing")).toBe(1);
  await push.receive(key);
  expect(push.pushesTo("failing")).toBe(2);
});

test("a key has five addresses, and the oldest goes", async () => {
  const key = newKey();
  const names = Array.from({ length: 6 }, (_, index) => `many${index}`);
  for (const name of names) {
    await push.register(key, name);
    push.server.timeShift += DAY;
  }
  await push.receive(key);
  expect(names.map(push.pushesTo)).toEqual([0, 1, 1, 1, 1, 1]);
  push.server.timeShift = 0;
});

test("a registration survives a restart and ends 14 to 15 days later", async () => {
  const key = newKey();
  await push.register(key, "lasting");
  await push.restart();
  push.server.timeShift = 14 * DAY;
  push.server.cleanUp();
  await push.receive(key);
  expect(push.pushesTo("lasting")).toBe(1);
  await Bun.sleep(PAUSE * 1000);
  push.server.timeShift = 15 * DAY;
  push.server.cleanUp();
  await push.receive(key);
  expect(push.pushesTo("lasting")).toBe(1);
  push.server.timeShift = 0;
});

test("a key gets 100 pushes a day, and an address 300", async () => {
  const fast = await startPush({ pause: 0 });
  const [offer, ...chats] = Array.from({ length: 4 }, newKey) as [Signer, ...Signer[]];
  for (const key of [offer, ...chats]) await fast.register(key, "busy");
  /** Until there was no push for a while. */
  const flood = async ({ pubkey }: Signer) => {
    for (let last = Date.now(), count = -1; Date.now() - last < 100; await Bun.sleep(3)) {
      fast.relay.receive(pubkey);
      if (count !== fast.posted.length) [last, count] = [Date.now(), fast.posted.length];
    }
  };
  await flood(offer);
  expect(fast.pushesTo("busy")).toBe(100);
  for (const chat of chats) await flood(chat);
  expect(fast.pushesTo("busy")).toBe(300);
  fast.server.timeShift = 1.1 * DAY;
  await fast.receive(offer);
  expect(fast.pushesTo("busy")).toBe(301);
}, 20_000);

test("junk for one key does not take the push at the end of a pause from another", async () => {
  const short = await startPush({ pause: 0.02 });
  const [offer, chat] = [newKey(), newKey()];
  for (const key of [offer, chat]) await short.register(key, "both");
  while (short.pushesTo("both") < 100) await short.receive(offer);
  await short.receive(chat);
  expect(short.pushesTo("both")).toBe(101);
  short.relay.receive(chat.pubkey);
  short.relay.receive(chat.pubkey);
  await short.receive(offer);
  await until(() => short.pushesTo("both") === 103);
}, 20_000);

test("servers that never answer do not hold up the others", async () => {
  const busy = await startPush({ pause: 0.1 });
  const silent = Array.from({ length: 60 }, newKey);
  for (const [index, key] of silent.entries())
    for (let address = 0; address < 5; address++) await busy.register(key, `silent${index}-${address}`);
  const good = newKey();
  await busy.register(good, "good");
  const flood = setInterval(() => {
    for (const { pubkey } of silent) busy.relay.receive(pubkey);
  }, 100);
  // All 300 were tried once by then, 100 at the same time.
  await Bun.sleep(4 * SILENCE);
  for (let wrap = 1; wrap <= 5; wrap++) {
    await busy.receive(good);
    expect(busy.pushesTo("good")).toBe(wrap);
    await Bun.sleep(100);
  }
  clearInterval(flood);
  expect(busy.posted).toHaveLength(305);
}, 20_000);

test("an IP address gets 1000 registrations a day", async () => {
  const { server } = push;
  const send = (ip: string) =>
    server.fetchFrom(ip)("https://push.test/v1/wakes", { method: "POST", body: "{}" });
  const statuses = await Promise.all(Array.from({ length: 1010 }, () => send("192.0.2.1")));
  expect(statuses.filter(({ status }) => status === 429)).toHaveLength(10);
  expect((await send("192.0.2.2")).status).toBe(401);
});

test("when all places are taken, only those who have one can go on", async () => {
  const small = await startPush({ places: 1 });
  const key = newKey();
  await small.register(key, "first");
  small.server.cleanUp();
  expect(small.server.logs).toContain('{"alert":"no_places_left"}');
  await expect(small.register(newKey(), "second")).rejects.toMatchObject({
    status: 507,
    code: "insufficient_storage",
  });
  await small.register(key, "first");
  await small.register(key, "first", null);
  small.server.cleanUp();
  await small.register(newKey(), "second");
});

test("only the key itself can register, for this server and with the right time", async () => {
  const { server } = push;
  const key = newKey();
  const body = { url: addressOf("e"), letter: "AAAA" };
  const thief = newKey();
  const forged: Signer = {
    pubkey: key.pubkey,
    signEvent: async (template) => ({ ...(await thief.signEvent(template)), pubkey: key.pubkey }),
  };
  await expect(push.register(forged, "e")).rejects.toMatchObject({ code: "unauthorized" });
  await expect(push.register(key, "e", letter, server.now() - 700)).rejects.toMatchObject({
    code: "wrong_clock",
  });
  expect(await errorOf(await postTo(server, "wakes", body))).toBe("unauthorized");
  const elsewhere = await signed(key, body, "https://other.test/v1/wakes");
  expect(await errorOf(elsewhere)).toBe("unauthorized");
  expect((await signed(key, body)).status).toBe(200);
});

/** A request made by hand. `u` is the address it is signed for. */
async function signed(key: Signer, body: object, u = "https://push.test/v1/wakes"): Promise<Response> {
  const payload = new Bun.CryptoHasher("sha256").update(JSON.stringify(body)).digest("hex");
  const tags = Object.entries({ u, method: "POST", payload });
  const event = await key.signEvent({ kind: 27235, created_at: push.server.now(), tags, content: "" });
  return postTo(push.server, "wakes", body, { Authorization: authorizationHeader(event) });
}

test.each([
  "http://ntfy.sh/a",
  "https://127.0.0.1/a",
  "https://2130706433/a",
  "https://0x7f.1/a",
  "https://10.0.0.1./a",
  "https://[::1]/a",
  "https://[::ffff:10.0.0.1]/a",
  "https://localhost/a",
  "https://ntfy.sh:8443/a",
  "https://user@ntfy.sh/a",
  "https://:password@ntfy.sh/a",
  "https://ntfy.sh/a#1",
  `https://ntfy.sh/${"a".repeat(1000)}`,
  "ntfy.sh/a",
  17,
])("the address %p is refused", async (url) => {
  const response = await signed(newKey(), { url, letter: "AAAA" });
  expect(await errorOf(response)).toBe("invalid_request");
});

test.each(["", "not base64", undefined, 17, "A".repeat(684)])(
  "the letter %p is refused",
  async (sealed) => {
    const body = { url: addressOf("f"), letter: sealed };
    const response = await signed(newKey(), body);
    expect(await errorOf(response)).toBe("invalid_request");
  },
);

test("a stolen database shows no IP address, no push address and no key", async () => {
  const { server } = push;
  const key = newKey();
  await push.register(key, "stolen");
  await server.restart();
  for (const secret of ["198.51.100.1", "push.example.net", key.pubkey]) expect(server.written()).not.toContain(secret);
  expect(server.logs.join("")).toContain('"push 201"');
  expect(server.logs.join("")).not.toContain("push.example.net");
});

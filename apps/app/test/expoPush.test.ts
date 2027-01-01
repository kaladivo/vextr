import { beforeEach, expect, mock, test } from "bun:test";
import type { GooglePush, UnifiedPush } from "@vextr/unified-push";

const CHATS = "chats";
const FRIEND = "ab".repeat(32);

const keychain = new Map<string, string>();
const called: string[] = [];
const note = (name: string) => async () => void called.push(name);
let runTask: (payload: object) => Promise<unknown> = async () => {};
let isOffline = false;
let platform: "ios" | "android" = "ios";

mock.module("react-native", () => ({
  Platform: {
    get OS() {
      return platform;
    },
  },
}));
mock.module("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));
mock.module("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItem: (name: string) => keychain.get(name) ?? null,
  setItem: (name: string, value: string) => void keychain.set(name, value),
  deleteItemAsync: async (name: string) => void keychain.delete(name),
}));
mock.module("expo-task-manager", () => ({
  defineTask(_: string, run: (body: object) => Promise<unknown>) {
    runTask = (data) => run({ data });
  },
}));
mock.module("expo-notifications", () => ({
  registerTaskAsync: note("register the task"),
  unregisterTaskAsync: note("unregister the task"),
  setAutoServerRegistrationEnabledAsync: note("no updates to Expo"),
  unregisterForNotificationsAsync: note("give up the address"),
  async getExpoPushTokenAsync() {
    called.push("get a token");
    if (isOffline) throw new Error("offline");
    return { type: "expo", data: "ExponentPushToken[a]" };
  },
}));
const withGoogle = (googlePush: GooglePush | null) => mock.module("@vextr/unified-push", () => ({ unifiedPush: null, googlePush }));
withGoogle(null);
// Not followed by the compiler, because the types of React Native do not get along with those of Bun.
const FILE: string = "@/engine/device/expoPush";
const { createExpoPush } = (await import(FILE)) as { createExpoPush(projectId: string, runNow: () => Promise<void>): UnifiedPush };

let runs = 0;
const start = () => createExpoPush("project", async () => void runs++);
const pushWith = (data: object) => runTask({ data: { dataString: JSON.stringify(data) }, notification: null });
const nameIn = (address?: { readonly url: string }) => address?.url.split("/")[1];

async function startChosen() {
  const push = start();
  push.use("apple");
  push.register([FRIEND, CHATS]);
  await Bun.sleep(0);
  return push;
}

beforeEach(() => {
  keychain.clear();
  called.length = 0;
  runs = 0;
  platform = "ios";
  withGoogle(null);
});

test("nothing happens before somebody chooses it", async () => {
  const push = start();
  push.use(null);
  push.register([CHATS]);
  await Bun.sleep(0);
  expect(called).toEqual([]);
  expect(push.addresses()).toEqual({});
  expect(push.distributors()).toEqual([{ id: "apple", name: "Apple" }]);
});

test("each channel has an address that does not show its key, and keeps it after a restart", async () => {
  const addresses = (await startChosen()).addresses();
  expect(addresses).toEqual({
    [FRIEND]: { url: expect.stringMatching(/^expo:ExponentPushToken\[a\]\/[\w-]{36}$/), platform: "ios" },
    [CHATS]: { url: expect.stringMatching(/^expo:ExponentPushToken\[a\]\/[\w-]{36}$/), platform: "ios" },
  });
  expect(nameIn(addresses[FRIEND])).not.toBe(nameIn(addresses[CHATS]));
  const again = start();
  again.use("apple");
  again.register([FRIEND, CHATS]);
  expect(again.addresses()).toEqual(addresses);
  await Bun.sleep(0);
  expect(called.filter((name) => name === "get a token")).toHaveLength(1);
});

test("a push runs the app for its channel, and a strange one does nothing", async () => {
  const push = await startChosen();
  await pushWith({ wake: "somebody else" });
  await runTask({ actionIdentifier: "tap" });
  await runTask({ data: {}, notification: null });
  expect([runs, push.woken(), push.lastWake()]).toEqual([0, [], null]);
  await pushWith({ wake: nameIn(push.addresses()[FRIEND]) });
  expect([runs, push.woken()]).toEqual([1, [FRIEND]]);
  expect(push.lastWake()).toBeGreaterThan(Date.now() / 1000 - 5);
  push.forgetWoken();
  expect(push.woken()).toEqual([]);
});

test("whoever turns it off is unknown to Expo, Apple and this phone", async () => {
  const push = await startChosen();
  called.length = 0;
  push.use(null);
  expect(push.addresses()).toEqual({});
  await Bun.sleep(0);
  expect(called).toEqual(["no updates to Expo", "give up the address", "unregister the task"]);
  expect(keychain.size).toBe(0);
});

test("whoever turns it off and on again at once has an address", async () => {
  const push = await startChosen();
  called.length = 0;
  push.use(null);
  await Promise.resolve();
  push.use("apple");
  push.register([CHATS]);
  await Bun.sleep(0);
  expect(called.slice(-2)).toEqual(["register the task", "get a token"]);
  expect(Object.keys(push.addresses())).toEqual([CHATS]);
});

test("without a network it asks for an address again when it is used again", async () => {
  isOffline = true;
  const push = await startChosen();
  expect(push.addresses()).toEqual({});
  isOffline = false;
  push.use("apple");
  await Bun.sleep(0);
  expect(Object.keys(push.addresses())).toEqual([FRIEND, CHATS]);
});

test("on Android a job does the work, and Google is offered only where it is", async () => {
  platform = "android";
  const woken: string[] = [];
  let isAvailable = false;
  withGoogle({ isAvailable: () => isAvailable, onPush: (channel) => void woken.push(channel) });
  const push = start();
  expect(push.distributors()).toEqual([]);
  isAvailable = true;
  expect(push.distributors()).toEqual([{ id: "google", name: "Google" }]);
  push.use("google");
  push.register([CHATS]);
  await Bun.sleep(0);
  await pushWith({ wake: nameIn(push.addresses()[CHATS]) });
  expect([runs, woken]).toEqual([0, [CHATS]]);
});

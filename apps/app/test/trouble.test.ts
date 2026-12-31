import { afterAll, afterEach, beforeAll, expect, setSystemTime, test } from "bun:test";
import { signal } from "@preact/signals-core";
import { bytesToHex, HOUR } from "@vextr/core";
import type { Database, StorageHealth, SyncRelay } from "@/engine/storage/database";
import { createMemoryCloud, type MemoryCloud } from "./support/memory";
import { meet, offersFor, openChat, publish, titles } from "./support/offers";
import { confirmPhone, createPerson, eventually, lookAround, PICTURE, recoveryKeyOf, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  setSystemTime();
});

type FetchArguments = Parameters<typeof fetch>;
/** Requests to one address go another way. */
function redirect(address: string, answer: (...request: FetchArguments) => Promise<Response>) {
  const changed = (...request: FetchArguments) => (String(request[0]).startsWith(address) ? answer(...request) : realFetch(...request));
  globalThis.fetch = Object.assign(changed, { preconnect: realFetch.preconnect });
}

const isRestored = (person: Person, step: string) => () => {
  const session = person.session.useSession();
  return session.state === "restoring" && session.step.type === step;
};

test("a restore waits for every sync relay", async () => {
  const first = createPerson(servers.config);
  await lookAround(first);
  const syncRelays = signal<readonly SyncRelay[]>([]);
  const config = { ...servers.config, syncRelays: ["wss://one.test/", "wss://two.test"] };
  const second = createPerson(config, {
    overrides: { openDatabase: async () => ({ ...first.cloud.open(), syncRelays, useSyncRelays: () => {} }) },
  });
  await eventually(() => second.session.useSession().state === "none", "no account");
  void second.session.restore(recoveryKeyOf(first));
  syncRelays.value = [{ address: "wss://one.test", state: "synced" }];
  await Bun.sleep(300);
  expect(second.session.useSession()).toEqual({ state: "restoring", step: { type: "searching" } });
  syncRelays.value = [...syncRelays.value, { address: "wss://two.test", state: "synced" }];
  await eventually(isRestored(second, "found"), "the account");
});

/** A device with one database for each account. */
function slowDisk(delay: number) {
  const secrets = new Map<string, string>();
  const clouds = new Map<string, MemoryCloud>();
  const openDatabase = async (secret: Uint8Array) => {
    const cloud = clouds.get(bytesToHex(secret)) ?? createMemoryCloud();
    clouds.set(bytesToHex(secret), cloud);
    await Bun.sleep(delay);
    return cloud.open();
  };
  return { clouds, secrets, person: createPerson(servers.config, { secrets, overrides: { openDatabase } }) };
}

test("the language of the link counts until another one is picked", async () => {
  const person = createPerson(servers.config, { overrides: { linkLanguage: "sk" } });
  const language = () => person.account.usePreferences().language;
  expect(language()).toBe("sk");
  await lookAround(person);
  person.account.setPreferences({ currency: "EUR" });
  expect(language()).toBe("sk");
  expect(person.drafts.useDraft("new")?.draft.languages).toEqual(["sk"]);
  person.account.setPreferences({ language: "system" });
  expect(language()).toBe("system");
});

test("a double tap makes one account", async () => {
  const { person, clouds } = slowDisk(100);
  await eventually(() => person.session.useSession().state === "none", "no account");
  person.session.lookAround();
  await Bun.sleep(30);
  person.session.lookAround();
  await eventually(() => person.session.useSession().state === "ready", "an account");
  await Bun.sleep(300);
  expect(clouds.size).toBe(1);
});

test("going back while an account opens leaves nothing of it", async () => {
  const { person, secrets } = slowDisk(200);
  await eventually(() => person.session.useSession().state === "none", "no account");
  const restored = person.session.restore("legal winner thank year wave sausage worth useful legal winner thank yellow");
  await Bun.sleep(50);
  person.session.cancelRestore();
  await restored;
  await Bun.sleep(100);
  expect(person.session.useSession().state).toBe("none");
  expect(secrets.size).toBe(0);
});

test("nothing is sent before it is saved", async () => {
  const cloud = createMemoryCloud();
  const health = signal<StorageHealth>("fine");
  const openDatabase = async (): Promise<Database> => ({ ...cloud.open(), health, saved: async () => health.value === "fine" });
  const [ana, cyril] = [createPerson(servers.config, { cloud, overrides: { openDatabase } }), createPerson(servers.config)];
  await Promise.all([lookAround(ana), lookAround(cyril)]);
  await meet(ana, cyril);
  health.value = "full";
  publish(ana, "Kolo", { to: "friends" });
  await Bun.sleep(1500);
  expect(titles(cyril)).toEqual([]);
  health.value = "fine";
  await eventually(() => titles(cyril).includes("Kolo"), "the offer", 15_000);
});

/** The app of one person, which can be closed and started again. */
function restartable() {
  const [cloud, secrets, local] = [createMemoryCloud(), new Map(), new Map()];
  let close = () => {};
  const start = () => createPerson(servers.config, { cloud, secrets, local, overrides: { claim: async ({ onLost }) => ((close = onLost), true) } });
  return {
    start,
    async close() {
      close();
      await Bun.sleep(200);
    },
  };
}

test("a clock that was behind hides no offer for good", async () => {
  const [ana, reader] = [createPerson(servers.config), restartable()];
  const cyril = reader.start();
  await Promise.all([lookAround(ana), lookAround(cyril)]);
  await meet(ana, cyril);
  await reader.close();
  publish(ana, "Kolo", { to: "friends" });
  await eventually(() => ana.offers.useMyOffers().active[0]?.publishing.state === "sent", "a sent offer");

  setSystemTime(Date.now() - 2 * HOUR * 1000);
  const behind = reader.start();
  await eventually(() => behind.session.useSession().state === "ready", "the account");
  await Bun.sleep(1500);
  await reader.close();
  setSystemTime();
  const right = reader.start();
  await eventually(() => offersFor(right).length === 1, "the offer");
});

test("an offer that was written with a clock ahead goes out again once the clock is right", async () => {
  const [author, reader] = [restartable(), restartable()];
  const [ana, cyril] = [author.start(), reader.start()];
  await Promise.all([lookAround(ana), lookAround(cyril)]);
  await meet(ana, cyril);
  await reader.close();
  setSystemTime(Date.now() + 3 * HOUR * 1000);
  publish(ana, "Kolo", { to: "friends" });
  await eventually(() => ana.offers.useMyOffers().active[0]?.publishing.state === "sent", "a sent offer");
  await author.close();
  setSystemTime();
  const later = reader.start();
  await eventually(() => later.session.useSession().state === "ready", "the account");
  await Bun.sleep(1500);
  expect(titles(later)).toEqual([]);
  author.start();
  await eventually(() => titles(later).includes("Kolo"), "the offer", 15_000);
});

test("a wrong clock is noticed", async () => {
  redirect(`${servers.config.verifier.baseUrl}/`, async (...request) => {
    const answer = await realFetch(...request);
    if (!String(request[0]).endsWith("challenge")) return answer;
    const body: { expires_at: number } = await answer.json();
    return Response.json({ ...body, expires_at: body.expires_at + 2 * HOUR });
  });
  const person = createPerson(servers.config);
  await lookAround(person);
  await eventually(() => person.app.useStatus().wrongClock, "a notice");
});

test("a second device sends a picture only once it is uploaded", async () => {
  const [ana, cyril] = [createPerson(servers.config), createPerson(servers.config)];
  await Promise.all([lookAround(ana), lookAround(cyril)]);
  await meet(ana, cyril);
  const chat = await openChat(ana, cyril);
  const second = createPerson(servers.config, { cloud: ana.cloud });
  await eventually(() => second.session.useSession().state === "none", "no account");
  void second.session.restore(recoveryKeyOf(ana));
  await eventually(isRestored(second, "found"), "the account");
  second.session.finishRestore();

  redirect(servers.config.photoServers[0] ?? "", async () => {
    throw new TypeError("No connection");
  });
  void ana.chats.sendPhoto(chat, PICTURE);
  const picturesOf = (person: Person) => person.chats.useMessages(chat).filter(({ content }) => content.type === "photo");
  await eventually(() => picturesOf(second).length === 1, "the picture on both devices");
  await Bun.sleep(1500);
  expect(picturesOf(cyril)).toEqual([]);
  globalThis.fetch = realFetch;
  await eventually(() => picturesOf(cyril).length === 1, "the picture", 15_000);
});

test("a new directory costs no lookups at the others", async () => {
  const person = createPerson(servers.config);
  await lookAround(person);
  await confirmPhone(person, "601200001");
  await person.phone.typeContacts("601200002, Eva\n601200003, Jan");
  person.phone.startLookup();
  await eventually(() => person.phone.useLookup().state === "finished", "a lookup");
  await Bun.sleep(300);

  const asked = new Map<string, number>();
  redirect("http", async (...request) => {
    const url = new URL(String(request[0]));
    const blinded: unknown[] = url.pathname.endsWith("/evaluate") ? JSON.parse(String(request[1]?.body)).blinded : [];
    if (blinded.length > 0) asked.set(url.origin, (asked.get(url.origin) ?? 0) + blinded.length);
    return realFetch(...request);
  });
  const third = servers.startDirectory("localhost", 0);
  const plan = await person.network.planDirectories({ add: third.baseUrl });
  if (!plan.ok) throw new Error(plan.reason);
  person.network.changeDirectories(plan.value);
  await eventually(() => person.network.useNetwork().servers.directories.length === 3 && person.phone.useLookup().state === "finished", "the change");
  // Both contacts and my own number.
  expect(Object.fromEntries(asked)).toEqual({ [third.baseUrl]: 3 });
});

test("a device that restarts while an account is deleted has no account", async () => {
  const cloud = createMemoryCloud();
  const person = createPerson(servers.config, {
    cloud,
    overrides: { openDatabase: async () => ({ ...cloud.open(new Map()), destroy: () => new Promise(() => {}) }) },
  });
  await lookAround(person);
  void person.account.deleteAccount();
  await eventually(() => person.session.useSession().state === "none", "the welcome screen");
  await Bun.sleep(0);
  expect(person.secrets.size).toBe(0);
});

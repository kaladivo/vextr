import { afterAll, afterEach, beforeAll, expect, setSystemTime, test } from "bun:test";
import { signal } from "@preact/signals-core";
import { DAY, KIND, unixNow } from "@vextr/core";
import type { SyncRelay } from "@/engine/storage/database";
import { rowId } from "@/engine/storage/tables";
import { readInvite } from "./support/invites";
import { copyOf, createMemoryCloud, sync } from "./support/memory";
import { createClub, insideOf, isSent, meet, offersFor, openChat, publish, titles } from "./support/offers";
import { bringPhone, createPerson, eventually, lookAround, reopen, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());
afterEach(() => setSystemTime());

/** Like a phone, which has no connections while the app is not on the screen. */
const phone = { overrides: { sleepsInBackground: true } };
async function newPhone(local = new Map()) {
  const person = createPerson(servers.config, { ...phone, local });
  await lookAround(person);
  expect((await person.account.setNotifications(true)).ok).toBe(true);
  return person;
}
type MemoryLocal = Parameters<Person["cloud"]["open"]>[0];
/** The system starts the app, and nobody looks at it. */
const coldStart = (person: Person, local: MemoryLocal) => reopen(person, servers.config, { ...phone, local, isActive: false });
const goTo = (time: number) => setSystemTime(time * 1000);
const wraps = () => servers.relays.flatMap(({ stored }) => [...stored.values()].filter(({ kind }) => kind === KIND.wrap)).length;

test("whoever opens an invite sees all offers after the other phone woke up once, and is announced once", async () => {
  const local = new Map();
  const [ana, nova] = [await newPhone(local), await newPhone()];
  for (const title of ["Kolo", "Stůl"]) publish(ana, title, { to: "friends" });
  ana.invites.setMyName("Ana");
  const invite = readInvite(ana);
  ana.setActive(false);
  expect((await nova.invites.addFriend(invite, { nickname: "Ana", myName: "Nova" })).ok).toBe(true);
  await Bun.sleep(1000);
  nova.setActive(false);

  // The two are never online together.
  await Promise.all([ana.wake(), ana.wake()]);
  expect(ana.shown).toEqual([{ type: "new friend" }]);
  nova.setActive(true);
  await eventually(() => titles(nova).length === 2, "all offers");

  const offer = offersFor(nova)[0]?.id ?? "";
  const asked = nova.market.request(offer, "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  await Bun.sleep(1000);
  /** The system says only after the request has arrived that it allows them. */
  const notifications = { ...ana.device.notifications, access: () => Bun.sleep(1000).then(() => "allowed" as const) };
  const again = await reopen(ana, servers.config, { overrides: { ...phone.overrides, notifications }, local, isActive: false });
  await again.wake();
  expect(ana.shown.length).toBe(2);
  await Bun.sleep(3000);
  // Everything has been read already, so there is nothing to wait for.
  const startedAt = Date.now();
  await again.wake();
  expect(Date.now() - startedAt).toBeLessThan(5000);
  expect(ana.shown).toEqual([{ type: "new friend" }, { type: "request", chatId: asked.value }]);
}, 60_000);

test("a contact who joins sees my offers after my phone woke up once", async () => {
  const [ana, nova] = [await newPhone(), await newPhone()];
  await bringPhone(ana, "601400011", "601400012, Nova");
  publish(ana, "Kolo", { to: "friends" });
  ana.setActive(false);
  await bringPhone(nova, "601400012", "601400011, Ana");
  await Bun.sleep(1000);
  await ana.wake();
  expect(ana.shown).toEqual([{ type: "new friend" }]);
  await eventually(() => titles(nova).includes("Kolo"), "the offer");
}, 60_000);

test.each(["is woken", "is started"])("a phone that %s sends nothing before it knows what another device changed", async (how) => {
  const [local, cloud] = [new Map(), createMemoryCloud()];
  const syncRelays = signal<readonly SyncRelay[]>([]);
  const setSynced = (state: SyncRelay["state"]) => {
    syncRelays.value = servers.config.syncRelays.map((address) => ({ address, state }));
  };
  const slowly = { ...phone.overrides, openDatabase: async () => ({ ...cloud.open(local), syncRelays, useSyncRelays() {} }) };
  setSynced("synced");
  const ana = createPerson(servers.config, { cloud, overrides: slowly });
  const nova = await newPhone();
  await lookAround(ana);
  const club = createClub(ana);
  const bike = publish(ana, "Kolo", { to: "friends" });
  publish(ana, "Stůl", { to: "friends" });
  ana.invites.setMyName("Ana");
  const invite = readInvite(ana);
  await Bun.sleep(1000);
  ana.setActive(false);

  const other = copyOf(cloud);
  const tablet = await reopen(ana, servers.config, { ...phone, cloud: other });
  tablet.drafts.change(bike, { audience: { to: null, clubs: [club] } });
  expect(tablet.drafts.publish(bike).ok).toBe(true);
  await Bun.sleep(1000);
  tablet.setActive(false);
  expect((await nova.invites.addFriend(invite, { nickname: "Ana", myName: "Nova" })).ok).toBe(true);
  await Bun.sleep(500);

  setSynced("syncing");
  const woken = how === "is woken" ? ana : await reopen(ana, servers.config, { overrides: slowly, isActive: false });
  const before = wraps();
  const run = woken.wake();
  await Bun.sleep(3000);
  expect(wraps()).toBe(before);
  sync(other, cloud);
  setSynced("synced");
  await run;
  await eventually(() => titles(nova).length > 0, "the offer that is still for friends");
  expect(titles(nova)).toEqual(["Stůl"]);
}, 60_000);

test("only somebody who opens the app renews offers", async () => {
  const local = new Map();
  const [ana, ben] = [await newPhone(local), await newPhone()];
  await meet(ana, ben);
  publish(ana, "Kolo", { to: "friends" });
  await eventually(() => isSent(ana) && titles(ben).includes("Kolo"), "the offer");
  await Bun.sleep(500);
  const start = unixNow();
  for (const person of [ana, ben]) person.setActive(false);
  const state = async () => {
    const { tables } = await insideOf(ana, servers.config);
    return { sent: wraps(), revisions: [...tables.offer.rows().values()].map(({ offer }) => offer.revision), batches: tables.batch.rows().size };
  };
  const before = await state();
  expect(before).toMatchObject({ revisions: [1], batches: 1 });

  goTo(start + 25 * DAY);
  await ana.wake();
  expect(await state()).toEqual(before);
  const again = await coldStart(ana, local);
  await again.wake();
  expect(await state()).toEqual(before);

  again.setActive(true);
  // The text and the pointer, on two relays each.
  await eventually(() => wraps() === before.sent + 4, "the renewal");
  expect(await state()).toMatchObject({ revisions: [2], batches: 2 });
  expect(again.offers.useMyOffers().active[0]?.endsAt).toBeGreaterThan(start + 51 * DAY);
}, 60_000);

test("opening the app for a moment renews offers also while a sync server is away", async () => {
  const syncRelays = signal<readonly SyncRelay[]>([{ address: "wss://a.test", state: "synced" }, { address: "wss://b.test", state: "unreachable" }]);
  const cloud = createMemoryCloud();
  const openDatabase = async () => ({ ...cloud.open(), syncRelays, useSyncRelays() {} });
  const ana = createPerson({ ...servers.config, syncRelays: syncRelays.value.map(({ address }) => address) }, { cloud, overrides: { ...phone.overrides, openDatabase } });
  await lookAround(ana);
  const bike = publish(ana, "Kolo", { to: "friends" });
  const endsAt = () => ana.offers.useMyOffers().active.find(({ id }) => id === bike)?.endsAt ?? 0;
  const start = unixNow();
  ana.setActive(false);
  goTo(start + 27 * DAY);
  ana.setActive(true);
  await Bun.sleep(500);
  ana.setActive(false);
  await eventually(() => endsAt() > start + 53 * DAY, "the renewal");
}, 60_000);

test("an offer stays for at least 14 days after its author was here, and at most 28", async () => {
  const [ana, ben] = [await newPhone(), await newPhone()];
  await meet(ana, ben);
  publish(ana, "Kolo", { to: "friends" });
  await eventually(() => titles(ben).includes("Kolo"), "the offer");
  const start = unixNow();
  const open = async (person: Person, day: number) => {
    goTo(start + day * DAY);
    person.setActive(true);
    await Bun.sleep(500);
  };
  // Just before it would be renewed.
  await open(ana, 13);
  ana.setActive(false);
  await open(ben, 27.5);
  expect(titles(ben)).toEqual(["Kolo"]);
  await open(ben, 28.5);
  expect(titles(ben)).toEqual([]);
}, 60_000);

test("the phone plans a notice for the day before offers end", async () => {
  const ana = await newPhone();
  const notice = () => ana.planned.get("ending");
  const endOf = (id: string) => {
    const page = ana.offers.useMyOffer(id);
    return page.state === "ready" ? page.offer.endsAt : 0;
  };
  const bike = publish(ana, "Kolo", { to: "friends" });
  publish(ana, "Stůl", { to: "friends" });
  expect(notice()).toMatchObject({ notice: { type: "ending", count: 2 }, at: endOf(bike) - DAY });

  const start = unixNow();
  goTo(start + 20 * DAY);
  ana.setActive(true);
  await eventually(() => (notice()?.at ?? 0) > start + 45 * DAY, "the later notice");

  ana.account.setNoticeType("ending", false);
  expect(notice()).toBeUndefined();
  ana.account.setNoticeType("ending", true);
  expect(notice()).toBeDefined();
  for (const { id } of ana.offers.useMyOffers().active) ana.offers.end(id);
  expect(notice()).toBeUndefined();

  publish(ana, "Lampa", { to: "friends" });
  expect(notice()).toMatchObject({ notice: { count: 1 } });
  await ana.account.deleteAccount({ anyway: true });
  expect(ana.planned.size).toBe(0);
}, 60_000);

test("a new offer is announced once, whether the app was asleep or the system starts it for every look", async () => {
  const local = new Map();
  const [ana, ben] = [await newPhone(local), await newPhone()];
  await meet(ana, ben);
  publish(ben, "Kolo", { to: "friends" });
  await eventually(() => titles(ana).includes("Kolo"), "the first offer");
  await Bun.sleep(500);
  ana.setActive(false);
  const wake = async () => {
    await eventually(() => isSent(ben), "the change");
    await Bun.sleep(500);
    await ana.wake();
    return ana.shown;
  };
  publish(ben, "Lampa", { to: "friends" });
  expect(await wake()).toEqual([{ type: "offers", count: 1 }]);
  expect(await wake()).toHaveLength(1);
  const tent = publish(ben, "Stan", { to: "friends" });
  expect((await wake()).slice(1)).toEqual([{ type: "offers", count: 2 }]);
  ben.offers.end(tent);
  expect(await wake()).toHaveLength(2);
  publish(ben, "Vařič", { to: "friends" });
  expect((await wake()).slice(2)).toEqual([{ type: "offers", count: 2 }]);

  const look = async () => {
    const again = await coldStart(ana, local);
    await again.wake();
    return again.shown;
  };
  expect(await look()).toEqual([]);
  publish(ben, "Stůl", { to: "friends" });
  await eventually(() => isSent(ben), "the second offer");
  expect(await look()).toEqual([{ type: "offers", count: 1 }]);
  expect(await look()).toEqual([]);
}, 60_000);

test("a phone that wakes up tells nothing about what another device blocked or reported in the meantime", async () => {
  const cloud = createMemoryCloud();
  const syncRelays = signal<readonly SyncRelay[]>([]);
  const setSynced = (state: SyncRelay["state"]) => {
    syncRelays.value = servers.config.syncRelays.map((address) => ({ address, state }));
  };
  setSynced("synced");
  const ana = createPerson(servers.config, {
    cloud,
    overrides: { ...phone.overrides, openDatabase: async () => ({ ...cloud.open(), syncRelays, useSyncRelays() {} }) },
  });
  const ben = await newPhone();
  await lookAround(ana);
  expect((await ana.account.setNotifications(true)).ok).toBe(true);
  await meet(ana, ben);
  const [blocked, open] = [await openChat(ana, ben, "Kolo"), await openChat(ana, ben, "Stůl")];
  await Bun.sleep(500);
  ana.setActive(false);

  for (const chat of [blocked, open]) expect(ben.chats.sendText(chat, "Kdy?", null).ok).toBe(true);
  for (const title of ["Lampa", "Stan"]) publish(ben, title, { to: "friends" });
  await eventually(() => isSent(ben), "both offers");
  const other = copyOf(cloud);
  const tablet = await reopen(ana, servers.config, { ...phone, cloud: other });
  tablet.chats.block(blocked);
  const lamp = await eventually(() => offersFor(tablet).find(({ title }) => title === "Lampa"), "the offer");
  tablet.market.report(lamp.id);
  await Bun.sleep(500);
  tablet.setActive(false);

  setSynced("syncing");
  const run = ana.wake();
  await Bun.sleep(2000);
  sync(other, cloud);
  setSynced("synced");
  await run;
  expect(ana.shown).toEqual([{ type: "message", chatId: open }, { type: "offers", count: 1 }]);
}, 60_000);

test("a phone whose app was updated goes on in the background before anybody agreed to the rules", async () => {
  const local = new Map();
  const [ana, ben] = [await newPhone(local), await newPhone()];
  await meet(ana, ben);
  publish(ana, "Kolo", { to: "friends" });
  const offer = await eventually(() => offersFor(ben)[0], "the offer");
  ana.setActive(false);
  ana.cloud.shared.get("setting")?.delete(rowId("rules"));
  const asked = ben.market.request(offer.id, "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  await Bun.sleep(1000);
  const updated = createPerson(servers.config, { ...phone, cloud: ana.cloud, secrets: ana.secrets, local, isActive: false });
  await updated.wake();
  expect(updated.shown).toEqual([{ type: "request", chatId: asked.value }]);
  expect(updated.session.useSession()).toEqual({ state: "rules" });
}, 60_000);

test("a request is announced also when the phone was off for days", async () => {
  const [ana, ben] = [await newPhone(), await newPhone()];
  await meet(ana, ben);
  publish(ana, "Kolo", { to: "friends" });
  const offer = await eventually(() => offersFor(ben)[0], "the offer");
  ana.setActive(false);
  const asked = ben.market.request(offer.id, "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  await Bun.sleep(1000);
  goTo(unixNow() + 3 * DAY);
  await ana.wake();
  expect(ana.shown).toEqual([{ type: "request", chatId: asked.value }]);
}, 60_000);

test("a run ends soon also when a relay shows nothing, or when the user came for a moment", async () => {
  const slow = await startServers({ closed: [2] });
  const ana = createPerson(slow.config, phone);
  await lookAround(ana);
  publish(ana, "Kolo", { to: "friends" });
  await Bun.sleep(1000);
  ana.setActive(false);
  const run = async (during = () => {}) => {
    const startedAt = Date.now();
    const done = ana.wake();
    await Bun.sleep(5);
    during();
    await done;
    return Date.now() - startedAt;
  };
  expect(await run()).toBeLessThan(5000);
  const visit = () => {
    ana.setActive(true);
    ana.setActive(false);
  };
  expect(await run(visit)).toBeLessThan(5000);
  await slow.stop();
}, 60_000);

test("a relay that always refuses does not hold up a run, and gets what it missed later", async () => {
  const slow = await startServers({ stubborn: [1] });
  const local = new Map();
  const ana = createPerson(slow.config, { ...phone, local });
  const nova = createPerson(slow.config);
  await Promise.all([ana, nova].map(lookAround));
  for (const title of ["Kolo", "Stůl"]) publish(ana, title, { to: "friends" });
  ana.invites.setMyName("Ana");
  const invite = readInvite(ana);
  ana.setActive(false);
  await nova.invites.addFriend(invite, { nickname: "Ana", myName: "Nova" });
  await Bun.sleep(500);
  const startedAt = Date.now();
  await ana.wake();
  expect(Date.now() - startedAt).toBeLessThan(8000);
  await eventually(() => titles(nova).length === 2, "all offers");
  expect(isSent(ana)).toBe(false);
  await slow.stop();
}, 60_000);

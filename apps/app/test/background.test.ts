import { afterAll, afterEach, beforeAll, expect, mock, setSystemTime, spyOn, test } from "bun:test";
import { signal } from "@preact/signals-core";
import { DAY, KIND, unixNow } from "@vextr/core";
import type { SyncRelay } from "@/engine/storage/database";
import { rowId } from "@/engine/storage/tables";
import { readInvite } from "./support/invites";
import { copyOf, createMemoryCloud, sync } from "./support/memory";
import { chatOf, createClub, forge, insideOf, isSent, meet, offersFor, openChat, publish, titles } from "./support/offers";
import { bringPhone, confirmPhone, createPerson, eventually, lookAround, reopen, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());
afterEach(() => {
  setSystemTime();
  mock.restore();
});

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
const wrapsTo = (key?: string, { relays } = servers) =>
  relays.flatMap(({ stored }) => [...stored.values()].filter(({ kind, tags }) => kind === KIND.wrap && (!key || tags.some(([, to]) => to === key))));
const wraps = () => wrapsTo().length;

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
  const [nova, ben] = [await newPhone(), await newPhone()];
  await lookAround(ana);
  await meet(ana, ben);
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
  tablet.people.remove(tablet.people.useFriends("")[0]?.id ?? "");
  // Reset on the phone at the last moment, which would send the new one to Ben.
  ana.people.resetCircle();
  await Bun.sleep(500);
  tablet.setActive(false);
  expect((await nova.invites.addFriend(invite, { nickname: "Ana", myName: "Nova" })).ok).toBe(true);
  await Bun.sleep(500);

  setSynced("syncing");
  const woken = how === "is woken" ? ana : createPerson(servers.config, { overrides: slowly, secrets: ana.secrets, isActive: false });
  const bens = (await insideOf(ben, servers.config)).keys.discovery("qr").pk;
  const [before, toBen] = [wraps(), wrapsTo(bens).length];
  const run = woken.wake();
  await Bun.sleep(3000);
  expect(wraps()).toBe(before);
  sync(other, cloud);
  setSynced("synced");
  await run;
  await eventually(() => titles(nova).length > 0, "the offer that is still for friends");
  expect(titles(nova)).toEqual(["Stůl"]);
  expect(wrapsTo(bens)).toHaveLength(toBen);
}, 60_000);

test.each(["while the phone sleeps", "while the app is open"])("nothing that waits for its turn goes to a friend whom another device blocks %s", async (when) => {
  let isBusy = false;
  const slow = await startServers({ isBusy: () => isBusy });
  const [ana, ben, cara] = [createPerson(slow.config, phone), createPerson(slow.config), createPerson(slow.config)];
  await Promise.all([ana, ben, cara].map(lookAround));
  for (const friend of [ben, cara]) await meet(ana, friend);
  const table = publish(ana, "Stůl", { to: "friends" });
  await eventually(() => isSent(ana) && [ben, cara].every((friend) => titles(friend).includes("Stůl")), "the first offer");
  await Bun.sleep(500);

  const { keys, epoch } = await insideOf(ben, slow.config);
  const peer = keys.discovery("qr").pk;
  const toBen = () => [peer, keys.epoch(epoch.value?.id ?? "").mailbox.pk].map((key) => wrapsTo(key, slow).length);
  const before = toBen();
  const seen = new Set<string>();
  const looking = setInterval(() => titles(ben).forEach((title) => seen.add(title)), 5);

  isBusy = true;
  ana.people.resetCircle();
  publish(ana, "Kolo", { to: "friends" });
  ana.drafts.change(table, { title: "Stůl s adresou" });
  expect(ana.drafts.publish(table).ok).toBe(true);
  await Bun.sleep(300);
  if (when === "while the phone sleeps") {
    ana.setActive(false);
    // Longer than the relays asked for, so that everything could go out at once.
    await Bun.sleep(2000);
  }
  const { tables } = await insideOf(ana, slow.config);
  tables.friend.change(rowId(peer), { blocked: true, removed: true });
  isBusy = false;
  if (when === "while the phone sleeps") void ana.wake();

  await eventually(() => ["Kolo", "Stůl s adresou"].every((title) => titles(cara).includes(title)), "both offers", 20_000);
  await eventually(() => isSent(ana), "everything", 20_000);
  await Bun.sleep(500);
  clearInterval(looking);
  expect({ toBen: toBen(), seen: [...seen] }).toEqual({ toBen: before, seen: ["Stůl"] });
  await slow.stop();
}, 60_000);

test("a number that another device gave up while the phone slept is not announced any more", async () => {
  let isBusy = true;
  const slow = await startServers({ isBusy: () => isBusy });
  const ana = createPerson(slow.config, phone);
  await lookAround(ana);
  await confirmPhone(ana, "601400051");
  const { tables } = await insideOf(ana, slow.config);
  const number = await eventually(() => [...tables.identity.rows().values()].find(({ announced }) => announced), "the first try");
  await Bun.sleep(300);
  ana.setActive(false);
  await Bun.sleep(2000);
  // The other device did not know of this try, so nobody would take the number away again.
  tables.identity.change(number.id, { removed: true, announced: { at: (number.announced?.at ?? 0) - 1, relays: [] } });
  isBusy = false;
  await ana.wake();
  expect(slow.relays.some(({ stored }) => [...stored.values()].some(({ kind }) => kind === KIND.discovery))).toBe(false);
  await slow.stop();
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

test("offers of a new friend are told together with those of others, and an old one is not told again", async () => {
  const [ana, ben, nova] = [await newPhone(), await newPhone(), await newPhone()];
  await meet(ana, ben);
  publish(ben, "Kolo", { to: "friends" });
  await eventually(() => titles(ana).includes("Kolo"), "the first offer");
  ana.invites.setMyName("Ana");
  const invite = readInvite(ana);
  await Bun.sleep(500);
  ana.setActive(false);
  publish(ben, "Lampa", { to: "friends" });
  await eventually(() => isSent(ben), "the second offer");
  await Bun.sleep(500);
  await ana.wake();
  expect(ana.shown).toEqual([{ type: "offers", count: 1 }]);

  publish(nova, "Stan", { to: "friends" });
  expect((await nova.invites.addFriend(invite, { nickname: "Ana", myName: "Nova" })).ok).toBe(true);
  await Bun.sleep(500);
  await ana.wake();
  expect(ana.shown.slice(1)).toEqual([{ type: "new friend" }, { type: "offers", count: 2 }]);
}, 60_000);

test("a new key of a friend is told once, however often the system starts the app", async () => {
  const local = new Map();
  const [ana, dana, newDana] = [await newPhone(local), await newPhone(), await newPhone()];
  await bringPhone(ana, "601400041", "601400042, Dana");
  await bringPhone(dana, "601400042", "601400041, Ana");
  await eventually(() => ana.people.usePeople().friends === 1, "Dana");
  await Bun.sleep(500);
  ana.setActive(false);
  await bringPhone(newDana, "601400042", "601400041, Ana");
  await Bun.sleep(1000);

  const first = await coldStart(ana, local);
  await first.wake();
  expect(first.shown).toEqual([{ type: "friend check", name: "Dana" }]);
  first.setActive(false);
  const second = await coldStart(ana, local);
  await second.wake();
  expect(second.shown).toEqual([]);

  const announced = async () => (await insideOf(ana, servers.config, local)).settings.local.get("announced");
  expect(await announced()).toHaveLength(1);
  second.people.answer(second.people.usePeople().questions[0]?.id ?? "", true);
  await eventually(() => second.people.usePeople().questions.length === 0, "the end of the question");
  await Bun.sleep(500);
  expect(await announced()).toEqual([]);
}, 60_000);

test("a request that was taken back, or is about an offer that has ended, is not told", async () => {
  const [ana, ben] = [await newPhone(), await newPhone()];
  await meet(ana, ben);
  publish(ana, "Kolo", { to: "friends" });
  const table = publish(ana, "Stůl", { to: "friends" });
  await eventually(() => titles(ben).length === 2, "the offers");
  const askFor = (title: string) => {
    const asked = ben.market.request(offersFor(ben).find((offer) => offer.title === title)?.id ?? "", "Ahoj");
    if (!asked.ok) throw new Error(asked.reason);
    return asked.value;
  };
  ben.setActive(false);
  const late = askFor("Stůl");
  ana.offers.end(table);
  await Bun.sleep(1000);
  ana.setActive(false);
  ben.setActive(true);
  const cancelled = askFor("Kolo");
  await Bun.sleep(500);
  ben.chats.cancelRequest(cancelled);
  await Bun.sleep(1000);
  await ana.wake();
  expect([chatOf(ana, late), chatOf(ana, cancelled)].map((chat) => chat?.phase.type)).toEqual(["offer ended", "cancelled"]);
  expect(ana.shown).toEqual([]);
}, 60_000);

test.each([["is woken", "60140002"], ["is started", "60140003"]])("a phone that %s neither tells nor takes back what another device read, blocked, reported, left out or answered in the meantime", async (how, numbers) => {
  const [local, cloud] = [new Map(), createMemoryCloud()];
  const syncRelays = signal<readonly SyncRelay[]>([]);
  const setSynced = (state: SyncRelay["state"]) => {
    syncRelays.value = servers.config.syncRelays.map((address) => ({ address, state }));
  };
  const overrides = { ...phone.overrides, openDatabase: async () => ({ ...cloud.open(local), syncRelays, useSyncRelays() {} }) };
  setSynced("synced");
  const ana = createPerson(servers.config, { cloud, overrides });
  const [ben, dana, newDana, eva] = [await newPhone(), await newPhone(), await newPhone(), await newPhone()];
  await lookAround(ana);
  expect((await ana.account.setNotifications(true)).ok).toBe(true);
  await meet(ana, ben);
  const [blocked, open, read] = [await openChat(ana, ben, "Kolo"), await openChat(ana, ben, "Stůl"), await openChat(ana, ben, "Židle")];
  await bringPhone(ana, `${numbers}1`, `${numbers}2, Dana\n${numbers}3, Eva`);
  await bringPhone(dana, `${numbers}2`, `${numbers}1, Ana`);
  await eventually(() => ana.people.usePeople().friends === 2, "Dana");
  await Bun.sleep(500);
  ana.setActive(false);
  // Until the phone looks for its contacts again. The clock goes on.
  const now = Date.now;
  spyOn(Date, "now").mockImplementation(() => now() + (DAY / 2) * 1000);

  for (const chat of [blocked, read]) expect(ben.chats.sendText(chat, "Kdy?", null).ok).toBe(true);
  // In several wraps, as from two devices of Ben.
  await forge(ben, servers, open, [{ type: "text", text: "Kdy?", re: null }]);
  for (const title of ["Lampa", "Stan"]) publish(ben, title, { to: "friends" });
  await eventually(() => isSent(ben), "both offers");
  const other = copyOf(cloud);
  const tablet = await reopen(ana, servers.config, { ...phone, cloud: other });
  tablet.chats.block(blocked);
  await eventually(() => chatOf(tablet, read)?.unread === 2, "the message after the request");
  tablet.chats.markRead(read);
  const lamp = await eventually(() => offersFor(tablet).find(({ title }) => title === "Lampa"), "the offer");
  tablet.market.report(lamp.id, "scam");
  tablet.people.leaveOut(tablet.people.useConnecting("")[0]?.id ?? "", true);
  await bringPhone(eva, `${numbers}3`, "601400099, Taxi");
  await bringPhone(newDana, `${numbers}2`, `${numbers}1, Ana`);
  const question = await eventually(() => tablet.people.usePeople().questions[0], "the question about the new key");
  expect(question).toMatchObject({ type: "new key", friend: { name: "Dana" } });
  tablet.people.answer(question.id, false);
  await Bun.sleep(500);
  tablet.setActive(false);

  setSynced("syncing");
  const woken = how === "is woken" ? ana : createPerson(servers.config, { cloud, overrides, secrets: ana.secrets, isActive: false });
  const run = woken.wake();
  await Bun.sleep(2000);
  sync(other, cloud);
  setSynced("synced");
  await run;
  expect(woken.shown).toEqual([{ type: "message", chatId: open }, { type: "offers", count: 1 }]);
  expect(woken.people.usePeople().questions).toEqual([]);
  expect((await insideOf(ana, servers.config)).friends.value).toHaveLength(2);
}, 60_000);

test.each(["is woken", "is started"])("while no sync server answers, a phone that %s goes on after a while, and at once when it is opened", async (how) => {
  const [local, cloud] = [new Map(), createMemoryCloud()];
  const unreachable = signal<readonly SyncRelay[]>([]);
  const overrides = { ...phone.overrides, openDatabase: async () => ({ ...cloud.open(local), syncRelays: unreachable, useSyncRelays() {} }) };
  const ana = createPerson(servers.config, { cloud, overrides });
  const ben = await newPhone();
  await lookAround(ana);
  expect((await ana.account.setNotifications(true)).ok).toBe(true);
  await meet(ana, ben);
  const chat = await openChat(ana, ben);
  await Bun.sleep(500);
  ana.setActive(false);
  const sleeping = () => (how === "is woken" ? ana : createPerson(servers.config, { cloud, overrides, secrets: ana.secrets, isActive: false }));

  expect(ben.chats.sendText(chat, "Kdy?", null).ok).toBe(true);
  await Bun.sleep(500);
  const woken = sleeping();
  await woken.wake();
  expect(woken.shown).toEqual([{ type: "message", chatId: chat }]);

  expect(ben.chats.sendText(chat, "Haló?", null).ok).toBe(true);
  await Bun.sleep(500);
  const opened = sleeping();
  const run = opened.wake();
  await Bun.sleep(1000);
  const isHere = () => opened.chats.useMessages(chat).some(({ content }) => content.type === "text" && content.text === "Haló?");
  expect(isHere()).toBe(false);
  opened.setActive(true);
  await eventually(isHere, "the message", 3000);
  opened.setActive(false);
  await run;
}, 90_000);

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

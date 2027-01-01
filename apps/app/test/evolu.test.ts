import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTables, loadTables, rowId } from "@/engine/storage/tables";
import type { Database } from "@/engine/storage/database";
import { createEvoluDevice, startHoldableConnection, startSyncRelay } from "./support/evolu";
import { readInvite } from "./support/invites";
import { chatOf, createClub, isSent, meet, openChat, publish, titles } from "./support/offers";
import { createPerson, eventually, lookAround, recoveryKeyOf, reopen } from "./support/person";
import { DISTRIBUTOR } from "./support/push";
import { startServers, type Servers } from "./support/servers";

const before = process.cwd();
let folder: string;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "vextr-evolu-"));
  process.chdir(folder);
});
afterAll(() => {
  process.chdir(before);
  rmSync(folder, { recursive: true, force: true });
});

const newSecret = () => crypto.getRandomValues(new Uint8Array(32));
async function openTables(database: Database) {
  const tables = createTables(() => database);
  await loadTables(tables, database);
  return tables;
}
const isSynced = (database: Database) => () => database.syncRelays.value.length > 0 && database.syncRelays.value.every(({ state }) => state === "synced");

test("rows sync between two devices, also when removed and written again", async () => {
  const { url } = await startSyncRelay();
  const secret = newSecret();
  const [first, second] = [await createEvoluDevice().open(secret), await createEvoluDevice().open(secret)];
  first.useSyncRelays([url]);
  const mine = await openTables(first);
  const id = rowId("mark");
  mine.mark.put(id, { offer: "a", saved: true });
  mine._wrap.put(rowId("wrap"), { at: 1 });
  await first.saved();
  await eventually(isSynced(first), "the first device is synced");

  second.useSyncRelays([url]);
  const theirs = await openTables(second);
  await eventually(isSynced(second), "the second device is synced");
  await second.catchUp();
  expect(theirs.mark.get(id)).toEqual({ id, offer: "a", saved: true, hidden: null, reported: null });
  // Tables with an underscore stay on the device.
  expect(theirs._wrap.rows().size).toBe(0);

  // Two devices change two columns of one row.
  theirs.mark.change(id, { hidden: true });
  mine.mark.change(id, { saved: false });
  await eventually(() => mine.mark.get(id)?.hidden === true && theirs.mark.get(id)?.saved === false, "both changes everywhere");

  theirs.mark.remove(id);
  await eventually(() => mine.mark.get(id) === undefined, "the removal");
  mine.mark.put(id, { offer: "a", saved: true, hidden: false });
  await eventually(() => theirs.mark.get(id)?.saved === true, "the return");
  await Promise.all([first.close(), second.close()]);
});

test("rows are there after a restart and gone after deleting the account", async () => {
  const [device, secret] = [createEvoluDevice(), newSecret()];
  const first = await device.open(secret);
  const tables = await openTables(first);
  for (let i = 0; i < 3000; i++) tables._wrap.put(rowId(String(i)), { at: i });
  await first.saved();
  await first.close();
  const again = await device.open(secret);
  expect((await openTables(again))._wrap.rows().size).toBe(3000);
  await again.destroy();
  const fresh = await device.open(secret);
  expect((await openTables(fresh))._wrap.rows().size).toBe(0);
  await fresh.close();
});

test("what a full disk refused is saved later, with the newest values", async () => {
  let isFull = false;
  const [device, secret] = [createEvoluDevice({ isFull: () => isFull }), newSecret()];
  const first = await device.open(secret);
  const tables = await openTables(first);
  const [kept, removed] = [rowId("kept"), rowId("removed")];
  tables.mark.put(removed, { offer: "b" });
  expect(await first.saved()).toBe(true);

  isFull = true;
  tables.mark.put(kept, { offer: "a", saved: true });
  tables.mark.remove(removed);
  expect(await first.saved()).toBe(false);
  expect(first.health.value).toBe("full");
  tables.mark.change(kept, { hidden: true });
  expect(await first.saved()).toBe(false);

  isFull = false;
  // Another row brings nothing of the others with it.
  tables._wrap.put(rowId("wrap"), { at: 1 });
  expect(await first.saved()).toBe(false);
  await eventually(() => first.health.value === "fine", "another try", 15_000);
  await first.close();
  const again = await device.open(secret);
  const rows = (await openTables(again)).mark.rows();
  expect([...rows.values()]).toEqual([{ id: kept, offer: "a", saved: true, hidden: true, reported: null }]);
  await again.close();
});

/** A phone or a tablet with the real database that syncs over this address. */
function newDevice({ config }: Servers, address: string) {
  const device = createEvoluDevice();
  const opened: Database[] = [];
  const openDatabase = async (secret: Uint8Array) => {
    const database = await device.open(secret);
    opened.push(database);
    return database;
  };
  return { config: { ...config, syncRelays: [address] }, overrides: { sleepsInBackground: true, openDatabase }, isSynced: () => opened.every((database) => isSynced(database)()) };
}

test("a phone that slept, and whose clock was set back, sends nothing to somebody whom another device left out in the meantime", async () => {
  const [servers, { url }] = [await startServers(), await startSyncRelay()];
  const connection = await startHoldableConnection(url);
  const [phone, tablet] = [newDevice(servers, connection.url), newDevice(servers, url)];
  const [ana, nova] = [createPerson(phone.config, phone), createPerson(servers.config)];
  await Promise.all([ana, nova].map(lookAround));
  const club = createClub(ana);
  const bike = publish(ana, "Kolo", { to: "friends" });
  publish(ana, "Stůl", { to: "friends" });
  ana.invites.setMyName("Ana");
  const invite = readInvite(ana);
  const onTablet = await reopen(ana, tablet.config, tablet);
  ana.setActive(false);
  await Bun.sleep(1000);
  await eventually(() => phone.isSynced() && tablet.isSynced(), "both are synced");

  connection.hold(true);
  onTablet.drafts.change(bike, { audience: { to: null, clubs: [club] } });
  expect(onTablet.drafts.publish(bike).ok).toBe(true);
  await Bun.sleep(1000);
  await eventually(tablet.isSynced, "the tablet has shared it");
  onTablet.setActive(false);
  expect((await nova.invites.addFriend(invite, { nickname: "Ana", myName: "Nova" })).ok).toBe(true);
  await Bun.sleep(500);

  expect(phone.isSynced()).toBe(true);
  const now = Date.now;
  const clock = spyOn(Date, "now").mockImplementation(() => now() - 15_000);
  const run = ana.wake();
  await Bun.sleep(3000);
  expect(titles(nova)).toEqual([]);
  connection.hold(false);
  await run;
  await eventually(() => titles(nova).length > 0, "the offer that is still for friends");
  await Bun.sleep(1000);
  expect(titles(nova)).toEqual(["Stůl"]);
  clock.mockRestore();
  connection.stop();
  await servers.stop();
}, 60_000);

test.each(["is woken", "is opened"])("a phone that %s before it knows of a block does not undo it", async (how) => {
  const [servers, { url }] = [await startServers(), await startSyncRelay()];
  const connection = await startHoldableConnection(url);
  const [phone, tablet] = [newDevice(servers, connection.url), newDevice(servers, url)];
  const ana = createPerson(phone.config, phone);
  const [ben, cyril, nova] = [createPerson(servers.config), createPerson(servers.config), createPerson(servers.config)];
  await Promise.all([ana, ben, cyril, nova].map(lookAround));
  expect((await ana.account.setNotifications(true)).ok).toBe(true);
  await meet(ana, cyril);
  ana.people.remove(ana.people.useFriends("")[0]?.id ?? "");
  const invites = [ben, cyril].map((guest) => {
    ana.invites.newCode();
    return { guest, invite: readInvite(ana) };
  });
  const onTablet = await reopen(ana, tablet.config, tablet);
  ana.setActive(false);
  await Bun.sleep(1000);
  await eventually(() => phone.isSynced() && tablet.isSynced(), "both are synced");

  connection.hold(true);
  for (const { guest, invite } of invites) expect((await guest.invites.addFriend(invite, { nickname: "Ana", myName: "Guest" })).ok).toBe(true);
  await eventually(() => onTablet.people.usePeople().friends === 2, "two friends on the tablet");
  for (const { id } of onTablet.people.useFriends("")) onTablet.people.block(id);
  await Bun.sleep(1000);
  await eventually(tablet.isSynced, "the tablet has shared it");

  const run = how === "is woken" ? ana.wake() : ana.setActive(true);
  await Bun.sleep(3000);
  connection.hold(false);
  await run;
  await eventually(() => ana.people.useBlocked().length === 2, "both blocks on the phone");
  expect(ana.shown).toEqual([]);
  ana.setActive(true);
  await meet(ana, nova);
  publish(ana, "Kolo", { to: "friends" });
  await eventually(() => isSent(ana) && titles(nova).includes("Kolo"), "the offer");
  for (const device of [ana, onTablet]) {
    expect(device.people.useBlocked()).toHaveLength(2);
    expect(device.people.usePeople().friends).toBe(1);
  }
  expect([ben, cyril].map(titles)).toEqual([[], []]);
  connection.stop();
  await servers.stop();
}, 60_000);

test("logging out of a phone keeps the account, which comes back with the recovery key, and the tablet goes on", async () => {
  const [servers, { url }] = [await startServers(), await startSyncRelay()];
  const connection = await startHoldableConnection(url);
  const newPhone = (address: string) => ({ ...newDevice(servers, address), push: servers.pushServer.createPhone() });
  const [phone, tablet] = [newPhone(connection.url), newPhone(url)];
  const [ana, ben] = [createPerson(phone.config, phone), createPerson(servers.config)];
  await Promise.all([ana, ben].map(lookAround));
  const key = recoveryKeyOf(ana);
  await meet(ana, ben, { host: "Ana", guest: "Ben" });
  const chat = await openChat(ana, ben);
  const onTablet = await reopen(ana, tablet.config, tablet);
  for (const device of [ana, onTablet]) {
    await device.account.setNotifications(true);
    device.account.setWaking(DISTRIBUTOR);
  }
  const addressesOf = ({ push }: typeof phone) => Object.values(push.addresses()).map((address) => address.url);
  await eventually(() => addressesOf(phone).length > 0 && addressesOf(tablet).length > 0, "addresses for pushes");
  await Bun.sleep(1000);
  const addresses = addressesOf(phone);

  connection.hold(true);
  ana.chats.sendText(chat, "Hned jsem tam", null);
  expect(await ana.account.logOut()).toEqual({ ok: false, reason: "not synced" });
  expect(ana.session.useSession().state).toBe("ready");
  expect(addressesOf(phone)).toEqual(addresses);
  connection.hold(false);
  expect((await ana.account.logOut()).ok).toBe(true);
  expect(ana.session.useSession().state).toBe("none");
  expect(ana.secrets.size).toBe(0);
  expect(addressesOf(phone)).toEqual([]);

  const pushes = servers.pushServer.posted.length;
  ben.chats.sendText(chat, "Čekám", null);
  const count = await eventually(() => {
    const { length } = onTablet.chats.useMessages(chat);
    return onTablet.chats.useMessages(chat).some(({ content }) => content.type === "text" && content.text === "Čekám") && length;
  }, "the message on the tablet");
  await eventually(() => servers.pushServer.posted.length > pushes, "a push for the tablet");
  expect(servers.pushServer.posted.slice(pushes).filter((address) => addresses.includes(address))).toEqual([]);

  expect((await ana.session.restore(key)).ok).toBe(true);
  await eventually(() => {
    const session = ana.session.useSession();
    return session.state === "restoring" && session.step.type === "found";
  }, "the account");
  ana.session.finishRestore();
  for (const device of [ana, onTablet]) {
    expect(device.people.useFriends("")).toMatchObject([{ name: "Ben" }]);
    expect(device.offers.useMyOffers().active).toMatchObject([{ title: "Kolo" }]);
    expect(chatOf(device, chat)?.phase.type).toBe("open");
    await eventually(() => device.chats.useMessages(chat).length === count, "all messages");
  }
  expect(titles(ben)).toEqual(["Kolo"]);

  connection.hold(true);
  ana.account.setName("Anna");
  expect((await ana.account.logOut()).ok).toBe(false);
  expect((await ana.account.logOut({ anyway: true })).ok).toBe(true);
  expect(ana.session.useSession().state).toBe("none");
  connection.stop();
  await servers.stop();
}, 90_000);

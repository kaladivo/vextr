import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Device } from "@/engine/device/device";
import { copyOf, createMemoryCloud, type MemoryCloud } from "./support/memory";
import { chatOf, meet, openChat, publish, titles } from "./support/offers";
import { bringPhone, createPerson, eventually, lookAround, type Person, PICTURE, recoveryKeyOf } from "./support/person";
import { DISTRIBUTOR } from "./support/push";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

const newPerson = async () => {
  const person = createPerson(servers.config);
  await lookAround(person);
  return person;
};

/** Somebody with an account of their own. What is opened in memory comes from `synced`. */
async function newVisitor(synced: MemoryCloud, overrides: Partial<Device> = {}): Promise<Person> {
  const own = createMemoryCloud();
  const openDatabase: Device["openDatabase"] = async (_, options) => (options?.memoryOnly ? synced : own).open();
  const visitor = createPerson(servers.config, { overrides: { openDatabase, ...overrides } });
  await lookAround(visitor);
  return visitor;
}

test("the recovery key alone ends the offers, the photos and the number of an account, and leaves the one of this device", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  await meet(host, guest);
  await bringPhone(host, "601700001", "601700002, Taxi");
  await host.drafts.addPhotos("new", [PICTURE]);
  const photo = await eventually(() => {
    const [added] = host.drafts.useDraft("new")?.draft.photos ?? [];
    return added?.state === "ready" && added.id;
  }, "the upload");
  publish(host, "Křeslo", { to: "friends" });
  await eventually(() => titles(guest).includes("Křeslo"), "the offer");
  const isKept = async () => (await fetch(`${servers.config.photoServers[0]}/${photo}`, { method: "HEAD" })).ok;
  expect(await isKept()).toBe(true);

  // The phone is off, so it does none of the work.
  const synced = copyOf(host.cloud);
  const phone = servers.pushServer.createPhone();
  const visitor = await newVisitor(synced, { push: phone });
  await visitor.account.setNotifications(true);
  visitor.account.setWaking(DISTRIBUTOR);
  publish(visitor, "Lampa", { to: "friends" });
  await eventually(() => Object.keys(phone.addresses()).length === 2, "push addresses");
  const [key, secrets, planned, addresses] = [recoveryKeyOf(visitor), new Map(visitor.secrets), new Map(visitor.planned), phone.addresses()];
  expect(await visitor.session.erase(recoveryKeyOf(host))).toMatchObject({ ok: true });
  await eventually(() => titles(guest).length === 0, "the end");
  expect(await isKept()).toBe(false);
  expect([...(synced.shared.get("identity")?.values() ?? [])]).toMatchObject([{ removed: 1 }]);

  expect(visitor.session.useSession()).toEqual({ state: "ready" });
  expect(recoveryKeyOf(visitor)).toBe(key);
  expect(visitor.secrets).toEqual(secrets);
  expect(visitor.planned).toEqual(planned);
  expect(phone.addresses()).toEqual(addresses);
  expect(await visitor.session.erase(recoveryKeyOf(host))).toMatchObject({ ok: true });
}, 60_000);

test("the account of this device is gone from it, too", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  await meet(host, guest);
  publish(host, "Křeslo", { to: "friends" });
  await eventually(() => titles(guest).includes("Křeslo"), "the offer");
  expect(await host.session.erase(recoveryKeyOf(host))).toMatchObject({ ok: true });
  expect(host.session.useSession().state).toBe("none");
  expect(host.secrets.size).toBe(0);
  await eventually(() => titles(guest).length === 0, "the end");
});

test("a wrong key and an unknown one change nothing", async () => {
  const visitor = await newVisitor(createMemoryCloud());
  const stranger = recoveryKeyOf(await newPerson());
  expect(await visitor.session.erase("vextr1wrong")).toEqual({ ok: false, reason: "invalid" });
  expect(await visitor.session.erase(stranger)).toEqual({ ok: false, reason: "nothing found" });
  expect(visitor.session.useSession()).toEqual({ state: "ready" });
});

test("what a server missed is sent with the next try", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  await meet(host, guest);
  publish(host, "Křeslo", { to: "friends" });
  await eventually(() => titles(guest).includes("Křeslo"), "the offer");
  const visitor = await newVisitor(copyOf(host.cloud));
  const key = recoveryKeyOf(host);
  await Promise.all(servers.relays.map((relay) => relay.stop()));
  expect(await visitor.session.erase(key)).toEqual({ ok: false, reason: "incomplete" });
  for (const relay of servers.relays) relay.restart();
  guest.app.retryConnection();
  expect(await visitor.session.erase(key)).toMatchObject({ ok: true });
  await eventually(() => titles(guest).length === 0, "the end", 25_000);
}, 90_000);

test("somebody who deletes the account leaves the open chats, and hears about a number that stays confirmed", async () => {
  const [ana, ben] = [await newPerson(), await newPerson()];
  await meet(ana, ben);
  await bringPhone(ana, "601700011", "601700012, Taxi");
  const chat = await openChat(ben, ana);
  const [discovery] = servers.relays;
  await eventually(() => ana.app.useStatus().queued === 0, "everything is out");
  await Bun.sleep(1000);
  await discovery?.stop();
  expect(await ana.account.deleteAccount()).toEqual({ ok: false, reason: "number not withdrawn" });
  await eventually(() => chatOf(ben, chat)?.phase.type === "left", "the end of the chat");
  discovery?.restart();
  await Bun.sleep(1000);
  ana.app.retryConnection();
  expect((await ana.account.deleteAccount()).ok).toBe(true);
}, 60_000);

import { afterAll, beforeAll, expect, setSystemTime, spyOn, test } from "bun:test";
import { DAY, unixNow } from "@vextr/core";
import type { Config } from "@/engine/config";
import { readInvite } from "./support/invites";
import { chatOf, meet, offersFor, openChat, publish, titles } from "./support/offers";
import { bringPhone, createPerson, eventually, lookAround, reopen, type Person } from "./support/person";
import { DISTRIBUTOR, type Phone } from "./support/push";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

type Local = Parameters<Person["cloud"]["open"]>[0];
type Woken = { readonly person: Person; readonly phone: Phone; readonly local: Local };
const sleeping = { overrides: { sleepsInBackground: true } };

/** Somebody whose phone can be woken. */
async function newPhone(config: Config = servers.config): Promise<Woken> {
  const [phone, local] = [servers.pushServer.createPhone(), new Map()];
  const person = createPerson(config, { ...sleeping, push: phone, local });
  await lookAround(person);
  await person.account.setNotifications(true);
  person.account.setWaking(DISTRIBUTOR);
  return { person, phone, local };
}

const stored = ({ local = new Map() }: Woken) =>
  [...(local.get("_value")?.values() ?? [])].flatMap(({ key, value }) => (key === "push" ? [JSON.parse(String(value)) as { registered: Record<string, number> }] : []))[0];
const registered = (woken: Woken) => Object.keys(stored(woken)?.registered ?? {});
const isRegistered = (woken: Woken, count: number) => eventually(() => registered(woken).length === count, `${count} registrations`);
const channels = ({ phone }: Woken) => Object.keys(phone.addresses()).length;

test("somebody who opens an invite sees the offers of a phone that is put away, and what they write wakes it", async () => {
  const ana = await newPhone();
  const nova = createPerson(servers.config);
  await lookAround(nova);
  for (const title of ["Kolo", "Stůl"]) publish(ana.person, title, { to: "friends" });
  ana.person.invites.setMyName("Ana");
  const invite = readInvite(ana.person);
  await isRegistered(ana, 3);
  expect(channels(ana)).toBe(2);
  ana.person.setActive(false);

  await nova.invites.addFriend(invite, { nickname: "Ana", myName: "Nova" });
  await eventually(() => titles(nova).length === 2, "all offers");
  expect(ana.person.shown).toEqual([{ type: "new friend", name: "Nova" }]);

  const asked = nova.market.request(offersFor(nova)[0]?.id ?? "", "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  const chatId = asked.value;
  await eventually(() => ana.person.shown.length === 2, "the request");
  ana.person.setActive(true);
  ana.person.chats.accept(chatId);
  await eventually(() => chatOf(nova, chatId)?.phase.type === "open", "the answer");
  ana.person.setActive(false);
  await eventually(() => nova.chats.sendText(chatId, "Kdy?", null).ok, "an open chat");
  await eventually(() => ana.person.shown.length === 3, "the message");
  expect(ana.person.shown.slice(1)).toEqual([{ type: "request", chatId }, { type: "message", chatId }]);
}, 60_000);

test("a contact who joins sees my offers, and the one who asked is woken by the answer", async () => {
  const [ana, nova] = [await newPhone(), await newPhone()];
  await bringPhone(ana.person, "601500011", "601500012, Nova");
  publish(ana.person, "Kolo", { to: "friends" });
  await isRegistered(ana, 3);
  // Until everybody can find her.
  await Bun.sleep(1000);
  ana.person.setActive(false);
  await bringPhone(nova.person, "601500012", "601500011, Ana");
  const offer = await eventually(() => offersFor(nova.person)[0], "the offer");
  const asked = nova.person.market.request(offer.id, "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  await isRegistered(nova, 3);
  nova.person.setActive(false);
  ana.person.setActive(true);
  await eventually(() => ana.person.chats.useChats("").requests.length === 1, "the request");
  ana.person.chats.accept(asked.value);
  await eventually(() => nova.person.shown.some(({ type }) => type === "message"), "the answer");
}, 60_000);

test("the push service knows only what is of use, and forgets it", async () => {
  const [ana, ben] = [await newPhone(), await newPhone()];
  await meet(ana.person, ben.person);
  const chat = await openChat(ana.person, ben.person);
  await isRegistered(ana, 2);
  await isRegistered(ben, 2);

  await ana.person.account.setNotifications(false);
  await isRegistered(ana, 1);
  expect(channels(ana)).toBe(1);
  await ana.person.account.setNotifications(true);
  await isRegistered(ana, 2);
  for (const { id } of ana.person.offers.useMyOffers().active) ana.person.offers.end(id);
  await isRegistered(ana, 1);

  ben.person.account.setWaking(null);
  await isRegistered(ben, 0);
  expect(channels(ben)).toBe(0);

  await ana.person.account.deleteAccount({ anyway: true });
  expect(registered(ana)).toEqual([]);
  expect(channels(ana)).toBe(0);
  const before = servers.pushServer.posted.length;
  ben.person.chats.sendText(chat, "Jsi tam?", null);
  await Bun.sleep(1000);
  expect(servers.pushServer.posted.length).toBe(before);
}, 60_000);

test("registers again after three days, also when the system starts the app, and not before", async () => {
  const ana = await newPhone();
  await isRegistered(ana, 1);
  const start = unixNow();
  const time = () => Object.values(stored(ana)?.registered ?? {})[0] ?? 0;
  const wakeAfter = async (days: number) => {
    setSystemTime((start + days * DAY) * 1000);
    const again = await reopen(ana.person, servers.config, { ...sleeping, push: ana.phone, local: ana.local, isActive: false });
    await again.wake();
  };
  await wakeAfter(2);
  expect(time()).toBeLessThan(start + DAY);
  await wakeAfter(4);
  expect(time()).toBeGreaterThanOrEqual(start + 4 * DAY);
  setSystemTime();
}, 60_000);

test("a push of its own shows whether the phone wakes", async () => {
  const { person, phone } = await newPhone();
  const fetched = spyOn(globalThis, "fetch");
  const real = fetched.getMockImplementation() ?? Bun.fetch;
  fetched.mockImplementation(((url: string, request?: RequestInit) =>
    String(url).startsWith("https://push.example.net/")
      ? servers.pushServer.post(String(url), new Uint8Array(request?.body as ArrayBuffer)).then((status) => new Response(null, { status }))
      : real(url, request)) as typeof fetch);
  expect(person.account.useWaking()).toMatchObject({ chosen: DISTRIBUTOR, lastWake: null });
  expect(await person.account.tryWaking()).toEqual({ ok: true, value: undefined });
  expect(person.account.useWaking()?.lastWake).toBeGreaterThan(unixNow() - 5);
  phone.use(null);
  expect((await person.account.tryWaking()).ok).toBe(false);
  fetched.mockRestore();
}, 60_000);

test("without the push service everything else works", async () => {
  const ana = await newPhone({ ...servers.config, pushService: { domain: "localhost", baseUrl: "http://localhost:1" } });
  const nova = createPerson(servers.config);
  await lookAround(nova);
  publish(ana.person, "Kolo", { to: "friends" });
  await meet(ana.person, nova);
  await eventually(() => titles(nova).includes("Kolo"), "the offer");
  expect(registered(ana)).toEqual([]);
  ana.person.setActive(false);
  const startedAt = Date.now();
  await ana.person.wake();
  expect(Date.now() - startedAt).toBeLessThan(5000);
}, 60_000);

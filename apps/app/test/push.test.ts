import { afterAll, beforeAll, expect, setSystemTime, spyOn, test } from "bun:test";
import { DAY, friendWrap, KIND, unixNow } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { Config } from "@/engine/config";
import { readInvite } from "./support/invites";
import { chatOf, forge, insideOf, meet, offersFor, openChat, publish, titles } from "./support/offers";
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
async function newPhone(config: Config = servers.config, phone = servers.pushServer.createPhone()): Promise<Woken> {
  const local = new Map();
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
  // After a push only pointers go out, so the texts have to be there.
  await Bun.sleep(500);
  ana.person.setActive(false);

  await nova.invites.addFriend(invite, { nickname: "Ana", myName: "Nova" });
  await eventually(() => titles(nova).length === 2, "all offers");
  expect(ana.person.shown).toEqual([{ type: "new friend" }]);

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
  // The two still have to meet.
  for (const { id } of ana.person.offers.useMyOffers().active) ana.person.offers.end(id);
  ana.person.setActive(false);
  ben.person.chats.sendText(chat, "Kde jsi?", null);
  await eventually(() => ana.person.shown.some(({ type }) => type === "message"), "the message");
  ana.person.setActive(true);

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

test("an account that could not be deleted is still woken", async () => {
  const lonely = await startServers();
  const ana = await newPhone(lonely.config, lonely.pushServer.createPhone());
  await bringPhone(ana.person, "601500031", "601500099, Taxi");
  await isRegistered(ana, 2);
  await Bun.sleep(1000);
  await lonely.relays[0]?.stop();
  expect(await ana.person.account.deleteAccount()).toEqual({ ok: false, reason: "number not withdrawn" });
  expect(ana.person.account.useWaking()?.chosen).toBe(DISTRIBUTOR);
  await ana.person.account.deleteAccount({ anyway: true });
  expect(registered(ana)).toEqual([]);
  await lonely.stop();
}, 60_000);

test("a chat that is blocked wakes only its author, whose offer stays, and nobody is told about it", async () => {
  const [ana, ben] = [await newPhone(), await newPhone()];
  await meet(ana.person, ben.person);
  await openChat(ana.person, ben.person, "Kolo");
  const lamp = await openChat(ana.person, ben.person, "Lampa");
  await isRegistered(ana, 3);
  await isRegistered(ben, 3);
  ben.person.market.report(offersFor(ben.person).find(({ title }) => title === "Kolo")?.id ?? "", "scam");
  await isRegistered(ben, 2);

  ana.person.chats.block(lamp);
  await Bun.sleep(1000);
  await isRegistered(ana, 3);
  ana.person.setActive(false);
  await forge(ben.person, servers, lamp, [{ type: "text", text: "Ozvi se!", re: null }]);
  await eventually(() => ana.phone.lastWake(), "a push");
  await Bun.sleep(3000);
  expect(ana.person.shown).toEqual([]);
}, 60_000);

test("a browser that shows the letters itself is woken only for chats, and by nothing while notifications are off", async () => {
  const phone = servers.pushServer.createPhone();
  const local = new Map();
  const person = createPerson(servers.config, { overrides: { showsLetters: true }, push: phone, local });
  const browser = { person, phone, local };
  await lookAround(person);
  await person.account.setNotifications(true);
  person.account.setWaking(DISTRIBUTOR);
  expect(await person.account.tryWaking()).toEqual({ ok: true, value: undefined });
  expect(registered(browser)).toEqual([]);

  publish(person, "Kolo", { to: "friends" });
  await isRegistered(browser, 1);
  expect(channels(browser)).toBe(1);
  await person.account.setNotifications(false);
  await isRegistered(browser, 0);
  expect(channels(browser)).toBe(0);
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
  // The clock was ahead for a while.
  await wakeAfter(300);
  await wakeAfter(20);
  expect(time()).toBeLessThan(start + 21 * DAY);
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

test("an address that the push service refuses does not hold up the others, and does not count as working", async () => {
  const phone = servers.pushServer.createPhone();
  const moved = (url: string) => url.replace(".net", ".net:8443");
  const addresses = () => Object.fromEntries(Object.entries(phone.addresses()).map(([channel, { url, ...keys }]) => [channel, { ...keys, url: channel === "chats" ? url : moved(url) }]));
  const ana = await newPhone(undefined, { ...phone, addresses });
  await eventually(() => channels(ana) === 1, "an address");
  expect((await ana.person.account.tryWaking()).ok).toBe(false);
  publish(ana.person, "Kolo", { to: "friends" });
  await isRegistered(ana, 1);
}, 60_000);

test.each(["refuses connections", "never answers"])("while the push service %s everything else works", async (problem) => {
  const silent = Bun.serve({ port: 0, idleTimeout: 0, fetch: () => new Promise<Response>(() => {}) });
  const port = problem === "never answers" ? silent.port : 1;
  const ana = await newPhone({ ...servers.config, pushService: { domain: "localhost", baseUrl: `http://localhost:${port}` } });
  const nova = createPerson(servers.config);
  await lookAround(nova);
  publish(ana.person, "Kolo", { to: "friends" });
  await meet(ana.person, nova);
  await eventually(() => titles(nova).includes("Kolo"), "the offer");
  expect(registered(ana)).toEqual([]);
  ana.person.setActive(false);
  const startedAt = Date.now();
  await ana.person.wake();
  expect(Date.now() - startedAt).toBeLessThan(9000);
  await silent.stop(true);
}, 60_000);

test("whoever wakes a phone through one key does not see which other keys are its own", async () => {
  const [eva, ben] = [await newPhone(), await newPhone()];
  const mallory = createPerson(servers.config);
  await lookAround(mallory);
  await bringPhone(eva.person, "601500021", "601500099, Taxi");
  for (const { person } of [eva, ben]) await meet(person, mallory);
  publish(eva.person, "Kolo", { to: "friends" });
  const { id: offer } = await eventually(() => offersFor(mallory)[0], "the offer");
  const asked = mallory.market.request(offer, "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  await isRegistered(eva, 3);
  eva.person.setActive(false);
  await Bun.sleep(1000);

  const { keys } = await insideOf(mallory, servers.config);
  const { keys: evas } = await insideOf(eva.person, servers.config);
  const me = keys.discovery("qr");
  const evaByQr = evas.discovery("qr").pk;
  const [watched, unwatched] = servers.relays;
  const answers = () => servers.relays.flatMap((relay) => [...relay.stored.values()]).filter(({ kind, tags }) => kind === KIND.wrap && tags.some(([, to]) => to === me.pk)).length;
  /** A hello that wakes nobody, and has to be answered with the circle. */
  let sentAt = unixNow();
  const hello = { type: "hello", relays: servers.config.roles.inbox, attestations: [], token: null, name: null, holds: null } as const;
  const helloTo = (to: string) => friendWrap(secp, hello, { author: me, to, now: ++sentAt });
  const sayHello = () => unwatched?.store(helloTo(evaByQr));
  const wakeThrough = async (key: string) => {
    const pushes = servers.pushServer.posted.length;
    watched?.store(helloTo(key));
    await eventually(() => servers.pushServer.posted.length > pushes, "the push");
    await Bun.sleep(3000);
  };
  const before = answers();
  for (const key of [offer, evas.discovery("tel:+420601500021").pk]) {
    sayHello();
    await wakeThrough(key);
  }
  expect(answers()).toBe(before);
  await wakeThrough(evaByQr);
  expect(answers()).toBeGreaterThan(before);

  // The next run by itself sends everything that is left, also what was written just before the phone was put away.
  const answered = answers();
  const isOpen = () => chatOf(mallory, asked.value)?.phase.type === "open";
  eva.person.chats.accept(asked.value);
  sayHello();
  await wakeThrough(offer);
  expect([answers(), isOpen()]).toEqual([answered, false]);
  await eva.person.wake();
  await eventually(() => answers() > answered && isOpen(), "the late answers");

  // Nor that a number was removed.
  eva.person.setActive(true);
  const { pk: byNumber } = evas.discovery("tel:+420601500021");
  const announced = () => servers.relays.flatMap((relay) => [...relay.stored.values()]).filter(({ pubkey }) => pubkey === byNumber).map(({ id }) => id).toSorted();
  const shown = announced();
  expect(shown.length).toBeGreaterThan(0);
  eva.person.account.removePhone(eva.person.account.useMe().phones[0]?.id ?? "");
  eva.person.setActive(false);
  await Bun.sleep(500);
  await wakeThrough(offer);
  expect(announced()).toEqual(shown);
  await eva.person.wake();
  await eventually(() => announced().join() !== shown.join(), "the withdrawal");
}, 60_000);

test("a phone that Google wakes is registered, tries itself through the push service and hears about a request", async () => {
  const ana = await newPhone(undefined, servers.pushServer.createGooglePhone());
  expect(await ana.person.account.tryWaking()).toEqual({ ok: true, value: undefined });
  expect(ana.person.account.useWaking()?.lastWake).toBeGreaterThan(unixNow() - 5);
  const nova = createPerson(servers.config);
  await lookAround(nova);
  await meet(ana.person, nova);
  publish(ana.person, "Kolo", { to: "friends" });
  const offer = await eventually(() => offersFor(nova)[0], "the offer");
  await isRegistered(ana, 2);
  ana.person.setActive(false);
  const asked = nova.market.request(offer.id, "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  await eventually(() => ana.person.shown.some(({ type }) => type === "request"), "the request");
}, 60_000);

test("runs end in the time that the system gives", async () => {
  const silent = Bun.serve({ port: 0, fetch: (request, server) => (server.upgrade(request) ? undefined : new Response()), websocket: { message() {} } });
  let run: (time?: number) => Promise<void> = async () => {};
  const config = { ...servers.config, roles: { inbox: [`ws://localhost:${silent.port}`], market: servers.config.roles.market } };
  const person = createPerson(config, { overrides: { sleepsInBackground: true, runInBackground: (work) => void (run = work) } });
  await lookAround(person);
  person.setActive(false);
  const startedAt = Date.now();
  // The time of the second runs while it waits for the first.
  await Promise.all([run(3000), run(3000)]);
  expect(Date.now() - startedAt).toBeLessThan(5500);
  await silent.stop(true);
}, 60_000);

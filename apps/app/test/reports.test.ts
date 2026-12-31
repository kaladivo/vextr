import { afterAll, afterEach, beforeAll, expect, setSystemTime, test } from "bun:test";
import { bodyKey, DAY, HOUR, jobWrap, MINUTE, monthOf, newId, openWrap, parseReport, planPosting, REPORT_REASONS, reportWrap, requestPass, unixNow, type Hex, type KeyPair, type Pass, type ReportReason } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import { DirectoryClient, secretKeySigner } from "@vextr/service-client";
import { copyOf } from "@/engine/directories";
import type { Config } from "@/engine/config";
import { createOffersState } from "@/engine/offersState";
import { chatOf, insideOf, meet, offersFor, publish, titles } from "./support/offers";
import { bringPhone, confirmPhone, createPerson, eventually, lookAround, reopen, type Person } from "./support/person";
import { DISTRIBUTOR } from "./support/push";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());
afterEach(() => setSystemTime());

const TIMEOUT = 90_000;
const EVERYONE = { to: "friends of friends" } as const;
/** Long enough for a report that must not come. */
const QUIET = 1500;
let number = 603900010;
let shared = 603800000;

type Circle = { readonly contacts: string; readonly join: (config?: Config, phone?: string) => Promise<Person> };
/** Strangers who all know the same number. */
function newCircle(): Circle {
  const contacts = `${shared++}, Eva`;
  return {
    contacts,
    async join(config = servers.config, phone = String(number++)) {
      const person = createPerson(config);
      await lookAround(person);
      await bringPhone(person, phone, contacts);
      return person;
    },
  };
}

const see = (person: Person, title: string) => eventually(() => offersFor(person).find((offer) => offer.title === title), title, 20_000);
const hiddenIn = ({ market }: Person) => market.useHiddenOffers().map(({ offer, by }) => [offer.title, by]);
const goTo = (time: number, ...people: readonly Person[]) => {
  setSystemTime(time * 1000);
  for (const person of people) person.setActive(true);
};

/** Hours before a new month, the new pass would start the wait again. */
const goToMiddleOfMonth = () => setSystemTime(new Date().setUTCDate(15));

/** Every reader has the key of the body. */
async function bodyOf(author: Person, offer: Hex): Promise<KeyPair> {
  const { tables, keys, requiredRoot } = await insideOf(author, servers.config);
  const own = [...tables.generation.rows().values()].find(({ offerId }) => keys.offer(offerId).pk === offer);
  if (!own) throw new Error("No such offer");
  return bodyKey(secp, requiredRoot(), own.offerId, own.generationId);
}

/** What a changed app of a reader could see. */
function reportsAt(body: KeyPair) {
  const wraps = servers.relays.flatMap(({ stored }) => [...stored.values()]).filter(({ tags }) => tags.some(([name, value]) => name === "p" && value === body.pk));
  return [...new Map(wraps.map((wrap) => [wrap.id, wrap])).values()].flatMap((wrap) => {
    const { rumor } = openWrap(secp, wrap, body, unixNow());
    return (rumor && parseReport(rumor, unixNow())) ?? [];
  });
}

/** The same one that the app of this person gets. */
async function passOf(person: Person): Promise<Pass> {
  const { attestations, keys, requiredRoot } = await insideOf(person, servers.config);
  const [own] = attestations.value;
  if (!own) throw new Error("No number");
  const client = new DirectoryClient({ ...servers.config.verifier, oprfKeys: { ...servers.config.verifier.oprfKeys } });
  const month = monthOf(unixNow());
  const { blinded, finish } = requestPass(secp, requiredRoot(), own.identifier, month, (await client.info()).pass_keys?.[month] ?? "");
  const pass = finish(await client.signPass(month, blinded, copyOf(own.attestation.event), secretKeySigner(keys.discovery(own.identifier).sk)));
  if (!pass) throw new Error("No pass");
  return pass;
}

const madeUp = () => crypto.getRandomValues(new Uint8Array(16));
/** What a changed app sends. */
function forge(root: Uint8Array, report: { readonly offer: Hex; readonly pass: Pass; readonly reason?: ReportReason; readonly at?: number }, body: KeyPair, sentAt = unixNow()) {
  const wrap = reportWrap(secp, root, { reason: "scam", at: unixNow(), ...report }, body.pk, sentAt);
  for (const relay of servers.relays) relay.store(wrap);
}

test("three people hide an offer from others and newcomers, but not from a friend of the author or whoever saved it, wrote about it or wants to see it", async () => {
  const circle = newCircle();
  const [author, friend] = [await circle.join(), await circle.join()];
  await meet(author, friend);
  const [ana, bara, cyril, dan, saver, writer] = await Promise.all(Array.from({ length: 6 }, () => circle.join())) as [Person, Person, Person, Person, Person, Person];
  publish(author, "Kolo", EVERYONE);
  publish(author, "Lampa", EVERYONE);
  const { id } = await see(dan, "Kolo");
  await Promise.all([ana, bara, cyril, saver, writer, friend, dan].flatMap((person) => [see(person, "Kolo"), see(person, "Lampa")]));
  saver.market.save(id, true);
  expect(writer.market.request(id, "Ahoj").ok).toBe(true);
  expect([ana, friend].map(({ market }) => market.useReportReach(id))).toEqual(["others", "nobody"]);

  ana.market.report(id, "scam");
  bara.market.report(id, "goods");
  friend.market.report(id, "hate");
  expect(titles(ana)).toEqual(["Lampa"]);
  const body = await bodyOf(author, id);
  await eventually(() => reportsAt(body).length === 2, "two reports");
  await Bun.sleep(QUIET);
  expect(reportsAt(body).map(({ reason }) => reason).toSorted()).toEqual(["goods", "scam"]);
  expect(titles(dan).toSorted()).toEqual(["Kolo", "Lampa"]);

  friend.market.hide(id, false);
  cyril.market.report(id, "scam");
  await eventually(() => hiddenIn(dan).length === 1, "an offer that three people reported");
  const newcomer = await circle.join();
  await eventually(() => hiddenIn(newcomer).length === 1, "the same for a newcomer", 20_000);
  for (const person of [dan, newcomer]) {
    expect(hiddenIn(person)).toEqual([["Kolo", { count: 3, reason: "scam" }]]);
    expect(titles(person)).toEqual(["Lampa"]);
  }
  expect(hiddenIn(ana)).toEqual([["Kolo", "my report"]]);
  expect(dan.market.request(id, "Ahoj")).toEqual({ ok: false, reason: "hidden" });
  await Bun.sleep(QUIET);
  for (const person of [friend, saver, writer]) expect(titles(person).toSorted()).toEqual(["Kolo", "Lampa"]);

  dan.market.hide(id, false);
  expect(titles(dan).toSorted()).toEqual(["Kolo", "Lampa"]);
  saver.market.save(id, false);
  expect(titles(saver)).toEqual(["Lampa"]);
}, TIMEOUT);

test("a changed app with one number has one vote, also with a new account", async () => {
  const circle = newCircle();
  const evilNumber = String(number++);
  const [author, evil, dan, ana, bara] = await Promise.all([circle.join(), circle.join(servers.config, evilNumber), circle.join(), circle.join(), circle.join()]);
  publish(author, "Kolo", EVERYONE);
  const { id } = await see(evil, "Kolo");
  await Promise.all([dan, ana, bara].map((person) => see(person, "Kolo")));
  const [body, pass] = [await bodyOf(author, id), await passOf(evil)];
  const root = (await insideOf(evil, servers.config)).requiredRoot();
  for (const reason of REPORT_REASONS) {
    forge(root, { offer: id, pass, reason }, body);
    forge(madeUp(), { offer: id, pass }, body);
    forge(madeUp(), { offer: id, pass: { ...pass, signature: btoa("x".repeat(256)) } }, body);
  }
  ana.market.report(id, "scam");
  await Bun.sleep(QUIET);
  expect(titles(dan)).toEqual(["Kolo"]);
  bara.market.report(id, "scam");
  await eventually(() => hiddenIn(dan).length === 1, "three people");

  const again = await circle.join(servers.config, evilNumber);
  await eventually(() => again.market.useReportReach(id) === "number used", "a number that has its pass");
}, TIMEOUT);

test("copying a text into a bad offer does nothing to the good one", async () => {
  const circle = newCircle();
  const [author, copycat, dan, ...others] = await Promise.all(Array.from({ length: 6 }, () => circle.join())) as [Person, Person, Person, ...Person[]];
  publish(author, "Kolo", EVERYONE);
  const good = await see(dan, "Kolo");
  publish(copycat, "Kolo", EVERYONE);
  await Promise.all([dan, ...others].map((person) => eventually(() => offersFor(person).length === 2, "both offers", 20_000)));
  const bad = offersFor(dan).find(({ id }) => id !== good.id)?.id ?? "";
  for (const person of others) person.market.report(bad, "scam");
  await eventually(() => hiddenIn(dan).length === 1, "the hidden copy");
  await Bun.sleep(QUIET);
  expect(offersFor(dan).map(({ id }) => id)).toEqual([good.id]);
}, TIMEOUT);

test("a report waits 10 to 60 minutes, for its owner to open the app, and can be taken back until then", async () => {
  goToMiddleOfMonth();
  const { reportDelay: _, ...config } = servers.config;
  const circle = newCircle();
  const [author, ana] = await Promise.all([circle.join(), circle.join(config)]);
  const names = Array.from({ length: 6 }, (_none, i) => `Kolo ${i}`);
  for (const name of names) publish(author, name, EVERYONE);
  const offers = await Promise.all(names.map((name) => see(ana, name)));
  const [first, second] = await Promise.all(offers.slice(0, 2).map(({ id }) => bodyOf(author, id))) as [KeyPair, KeyPair];
  const start = unixNow();
  for (const { id } of offers) ana.market.report(id, "other");
  ana.market.hide(offers[0]?.id ?? "", false);

  goTo(start + 10 * MINUTE - 5, ana);
  await Bun.sleep(QUIET);
  expect(reportsAt(second)).toEqual([]);
  ana.setActive(false);
  setSystemTime((start + HOUR) * 1000);
  await Bun.sleep(QUIET);
  expect(reportsAt(second)).toEqual([]);
  ana.setActive(true);
  const [report] = await eventually(() => reportsAt(second).length > 0 && reportsAt(second), "the report");
  // Not the time when somebody was in the app.
  expect(report?.at).toBeGreaterThan(unixNow() - DAY - MINUTE);
  expect(reportsAt(first)).toEqual([]);
}, TIMEOUT);

test("a report that waits does not go out when something wakes the phone, and does not hold up the run", async () => {
  goToMiddleOfMonth();
  const { reportDelay: _, ...config } = servers.config;
  const circle = newCircle();
  const author = await circle.join();
  const phone = servers.pushServer.createPhone();
  const ana = createPerson(config, { overrides: { sleepsInBackground: true }, push: phone });
  await lookAround(ana);
  await bringPhone(ana, String(number++), circle.contacts);
  await ana.account.setNotifications(true);
  ana.account.setWaking(DISTRIBUTOR);
  publish(author, "Kolo", EVERYONE);
  const { id } = await see(ana, "Kolo");
  const body = await bodyOf(author, id);
  const [address] = await eventually(() => Object.values(phone.addresses()).length > 0 && Object.values(phone.addresses()), "a push address");
  ana.market.report(id, "scam");
  await Bun.sleep(500);
  ana.setActive(false);
  setSystemTime((unixNow() + HOUR) * 1000);

  const startedAt = Bun.nanoseconds();
  await ana.wake();
  expect(Bun.nanoseconds() - startedAt).toBeLessThan(10e9);
  await servers.pushServer.post(address?.url ?? "", new Uint8Array());
  await Bun.sleep(5000);
  expect(phone.lastWake()).not.toBeNull();
  expect(reportsAt(body)).toEqual([]);
  goTo(unixNow() + MINUTE, ana);
  await eventually(() => reportsAt(body).length > 0, "the report");
}, TIMEOUT);

test("two devices of one person are one vote", async () => {
  const circle = newCircle();
  const [author, ana] = await Promise.all([circle.join(), circle.join()]);
  publish(author, "Kolo", EVERYONE);
  const second = await reopen(ana, servers.config);
  const [{ id }] = await Promise.all([see(ana, "Kolo"), see(second, "Kolo")]);
  ana.market.report(id, "scam");
  second.market.report(id, "scam");
  const body = await bodyOf(author, id);
  await eventually(() => reportsAt(body).length >= 2, "a report from each device");
  expect(new Set(reportsAt(body).map(({ key }) => key)).size).toBe(1);
}, TIMEOUT);

test("a report in a chat tells the readers of the offer, one about somebody who asked me tells nobody", async () => {
  const circle = newCircle();
  const [author, ana] = await Promise.all([circle.join(), circle.join()]);
  publish(author, "Kolo", EVERYONE);
  const { id } = await see(ana, "Kolo");
  const asked = ana.market.request(id, "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  await eventually(() => author.chats.useChats("").requests.length === 1, "the request");
  const body = await bodyOf(author, id);
  author.chats.report(asked.value, "hate");
  await eventually(() => chatOf(ana, asked.value)?.phase.type === "declined", "a refusal");
  await Bun.sleep(QUIET);
  expect(reportsAt(body)).toEqual([]);
  ana.chats.report(asked.value, "scam");
  expect(titles(ana)).toEqual([]);
  await eventually(() => reportsAt(body).length === 1, "the report");
}, TIMEOUT);

test("only the first ten reports of one person count", async () => {
  const circle = newCircle();
  const [author, evil, ana, bara, dan] = await Promise.all([circle.join(), circle.join(), circle.join(), circle.join(), circle.join()]);
  const names = Array.from({ length: 12 }, (_, i) => `Kolo ${i}`);
  for (const name of names) publish(author, name, EVERYONE);
  const ids = await Promise.all(names.map(async (name) => (await see(evil, name)).id));
  await Promise.all([ana, bara, dan].map((person) => eventually(() => titles(person).length === 12, "all offers", 20_000)));
  const [pass, { requiredRoot }] = [await passOf(evil), await insideOf(evil, servers.config)];
  const start = unixNow() - HOUR;
  for (const [i, offer] of ids.entries()) forge(requiredRoot(), { offer, pass, at: start + i }, await bodyOf(author, offer));
  const [first = "", last = ""] = [ids[0], ids[11]];
  for (const person of [ana, bara]) for (const id of [first, last]) person.market.report(id, "scam");
  await eventually(() => !titles(dan).includes("Kolo 0"), "three votes for the first one");
  await Bun.sleep(QUIET);
  expect(titles(dan)).toContain("Kolo 11");
}, TIMEOUT);

/** Friends of a friend, so the reader needs no number. */
async function withoutNumber(config = servers.config) {
  const [author, middle, reader] = [createPerson(servers.config), createPerson(servers.config), createPerson(config)];
  for (const person of [author, middle, reader]) await lookAround(person);
  await meet(author, middle);
  await meet(middle, reader);
  return { author, reader };
}

test("without a number a report counts only when one is confirmed within a week", async () => {
  const { author, reader } = await withoutNumber();
  for (const title of ["Kolo", "Lampa"]) publish(author, title, EVERYONE);
  const [kolo, lampa] = [await see(reader, "Kolo"), await see(reader, "Lampa")];
  expect(reader.market.useReportReach(kolo.id)).toBe("no number");
  const start = unixNow();
  reader.market.report(kolo.id, "scam");
  goTo(start + 3 * DAY, reader);
  reader.market.report(lampa.id, "scam");
  goTo(start + 8 * DAY, reader);
  await confirmPhone(reader, String(number++));
  const [koloBody, lampaBody] = [await bodyOf(author, kolo.id), await bodyOf(author, lampa.id)];
  await eventually(() => reportsAt(lampaBody).length === 1, "the report from five days ago");
  await Bun.sleep(QUIET);
  expect(reportsAt(koloBody)).toEqual([]);
}, TIMEOUT);

test("a report does not follow my new pass at once, or the verifier could tell whose it is", async () => {
  goToMiddleOfMonth();
  const { reportDelay: _, ...config } = servers.config;
  const { author, reader } = await withoutNumber(config);
  publish(author, "Kolo", EVERYONE);
  const { id } = await see(reader, "Kolo");
  const start = unixNow();
  reader.market.report(id, "scam");
  goTo(start + 2 * HOUR, reader);
  await confirmPhone(reader, String(number++));
  const body = await bodyOf(author, id);
  await Bun.sleep(QUIET);
  expect(reportsAt(body)).toEqual([]);
  goTo(start + 3 * HOUR + MINUTE, reader);
  await eventually(() => reportsAt(body).length === 1, "the report");
}, TIMEOUT);

test("an author cannot make a report go out again and again with a second body that nobody can reach", async () => {
  const dead = "ws://127.0.0.1:1";
  const circle = newCircle();
  const market = [...servers.config.roles.market, dead];
  const [author, ana] = await Promise.all([circle.join(), circle.join({ ...servers.config, roles: { ...servers.config.roles, market } })]);
  publish(author, "Kolo", EVERYONE);
  const { id } = await see(ana, "Kolo");
  const body = await bodyOf(author, id);
  const inside = await insideOf(author, servers.config);
  const offers = createOffersState(inside);
  for (const job of planPosting([...offers.mine.value.values()], inside.postingNetwork.value, new Map(), unixNow())) {
    if (job.type !== "pointer") continue;
    const wrap = jobWrap(secp, inside.requiredRoot(), { ...job, generation: { id: newId(), time: unixNow(), relays: [dead] } }, unixNow());
    for (const relay of servers.relays) relay.store(wrap);
  }
  await Bun.sleep(QUIET);
  const start = unixNow();
  ana.market.report(id, "scam");
  await eventually(() => reportsAt(body).length > 0, "the report");
  for (let minutes = 1; minutes <= 4; minutes++) {
    goTo(start + minutes * 2 * MINUTE, ana);
    await Bun.sleep(QUIET);
  }
  expect(reportsAt(body)).toHaveLength(1);
}, TIMEOUT);

test("made-up reports of the author do not keep the real ones from a newcomer", async () => {
  const circle = newCircle();
  const [author, dan, ...others] = await Promise.all(Array.from({ length: 5 }, () => circle.join())) as [Person, Person, ...Person[]];
  publish(author, "Kolo", EVERYONE);
  const { id } = await see(dan, "Kolo");
  await Promise.all(others.map((person) => see(person, "Kolo")));
  for (const person of others) person.market.report(id, "scam");
  await eventually(() => hiddenIn(dan).length === 1, "three reports");
  const body = await bodyOf(author, id);
  const pass = { month: monthOf(unixNow()), signature: btoa("x".repeat(256)) };
  // Relays send the newest first, so all of them come before the offer.
  for (let i = 0; i < 300; i++) forge(madeUp(), { offer: id, pass }, body, unixNow() + DAY);
  const newcomer = await circle.join();
  await eventually(() => hiddenIn(newcomer).length === 1, "the same for a newcomer", 30_000);
}, TIMEOUT);

test("a new month brings a new pass while the app runs, and months are counted apart", async () => {
  const today = new Date();
  const nextMonth = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1) / 1000;
  setSystemTime((nextMonth - HOUR) * 1000);
  const circle = newCircle();
  const [author, ana, bara, cyril, dan] = await Promise.all([circle.join(), circle.join(), circle.join(), circle.join(), circle.join()]);
  publish(author, "Kolo", EVERYONE);
  const { id } = await see(dan, "Kolo");
  await Promise.all([ana, bara, cyril].map((person) => see(person, "Kolo")));
  const body = await bodyOf(author, id);
  ana.market.report(id, "scam");
  bara.market.report(id, "scam");
  await eventually(() => reportsAt(body).length === 2, "two reports");

  goTo(nextMonth + HOUR, author, ana, bara, cyril, dan);
  cyril.market.report(id, "scam");
  await eventually(() => reportsAt(body).some(({ pass }) => pass.month === monthOf(nextMonth)), "a report with the new pass", 45_000);
  await Bun.sleep(QUIET);
  expect(titles(dan)).toEqual(["Kolo"]);
  for (const person of [ana, bara]) {
    person.market.hide(id, false);
    person.market.report(id, "scam");
  }
  await eventually(() => hiddenIn(dan).length === 1, "three reports of the new month", 45_000);
}, 120_000);

function verifierBehind(answer: (request: Request, pass: (request: Request) => Promise<Response>) => Response | Promise<Response>) {
  const { verifier } = servers.config;
  const pass = (request: Request) => fetch(new URL(new URL(request.url).pathname, verifier.baseUrl), request);
  const proxy = Bun.serve({ port: 0, fetch: (request) => answer(request, pass) });
  return { proxy, config: { ...servers.config, verifier: { ...verifier, baseUrl: proxy.url.origin } } };
}

test("a second key of the verifier for the same month is not used", async () => {
  const month = monthOf(unixNow());
  let shown = 0;
  let asked = 0;
  const { proxy, config } = verifierBehind(async (request, pass) => {
    if (request.url.endsWith("/pass")) asked++;
    if (!request.url.endsWith("featherbook.json")) return request.url.endsWith("/pass") ? new Response(null, { status: 503 }) : pass(request);
    const document = await (await pass(request)).json();
    shown++;
    return Response.json({ ...document, pass_keys: shown === 1 ? document.pass_keys : { [month]: btoa("x".repeat(256)) } });
  });
  const circle = newCircle();
  const [author, dan, ...others] = await Promise.all(Array.from({ length: 5 }, () => circle.join())) as [Person, Person, ...Person[]];
  publish(author, "Kolo", EVERYONE);
  await Promise.all([dan, ...others].map((person) => see(person, "Kolo")));
  const local = new Map();
  await reopen(dan, config, { local });
  await eventually(() => asked > 0, "a request for a pass");
  const again = await reopen(dan, config, { local });
  const { id } = await see(again, "Kolo");
  await eventually(() => shown > 1, "another key");
  await Bun.sleep(QUIET);
  for (const person of others) person.market.report(id, "scam");
  await eventually(() => hiddenIn(again).length === 1, "three passes of the first key");
  await proxy.stop(true);
}, TIMEOUT);

test("reports that come before the first answer of the verifier count after it", async () => {
  const circle = newCircle();
  const [author, dan, ...others] = await Promise.all(Array.from({ length: 5 }, () => circle.join())) as [Person, Person, ...Person[]];
  for (const title of ["Kolo", "Lampa"]) publish(author, title, EVERYONE);
  const { id } = await see(dan, "Kolo");
  await Promise.all(others.map((person) => see(person, "Kolo")));
  const body = await bodyOf(author, id);
  for (const person of others) person.market.report(id, "scam");
  await eventually(() => reportsAt(body).length === 3, "three reports");

  let isUp = false;
  const { proxy, config } = verifierBehind((request, pass) => (isUp ? pass(request) : new Response(null, { status: 503 })));
  const device = await reopen(dan, config);
  await see(device, "Lampa");
  await Bun.sleep(QUIET);
  expect(titles(device).toSorted()).toEqual(["Kolo", "Lampa"]);
  isUp = true;
  await eventually(() => hiddenIn(device).length === 1, "the reports from before", 30_000);
  await proxy.stop(true);
}, TIMEOUT);

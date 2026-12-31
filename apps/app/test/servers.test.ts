import { afterAll, beforeAll, expect, setSystemTime, test } from "bun:test";
import { bringPhone, confirmPhone, createPerson, eventually, lookAround } from "./support/person";
import { startFakeRelay } from "../../../packages/core/test/net/fake-relay";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers({ newNumbersPerDay: 2 });
});
afterAll(async () => {
  setSystemTime();
  await servers.stop();
});

const newPerson = async () => {
  const person = createPerson(servers.config);
  await lookAround(person);
  return person;
};

test("a new set of directories replaces the old one after everyone was looked up", async () => {
  const person = await newPerson();
  const { network } = person;
  await bringPhone(person, "601000021", "601000022, Dana\n601000023, Emil");
  const relay = servers.relays[0]?.url.replace("ws", "http") ?? "";
  const { verifier, directories } = servers.config;
  expect(await network.planDirectories({ add: relay })).toEqual({ ok: false, reason: "unsupported" });
  expect(await network.planDirectories({ add: "http://localhost:1" })).toEqual({ ok: false, reason: "unreachable" });
  expect(await network.planDirectories({ add: "http://example.com" })).toEqual({ ok: false, reason: "invalid address" });
  // The verifier has no part of a circle, and this directory would refuse everybody it confirmed.
  expect(await network.planDirectories({ add: verifier.baseUrl ?? "" })).toEqual({ ok: false, reason: "unsupported" });
  const stranger = servers.startDirectory("localhost", 0, { ...verifier, pubkey: "ab".repeat(32) });
  expect(await network.planDirectories({ add: stranger.baseUrl })).toEqual({ ok: false, reason: "other verifier" });

  const third = servers.startDirectory("localhost", 0);
  const twin = await network.planDirectories({ add: third.baseUrl });
  if (!twin.ok) throw new Error(twin.reason);
  // It names the relays of the app, and those need no word.
  expect(twin.value.relays).toEqual([]);
  network.changeDirectories(twin.value);
  const addresses = () => network.useNetwork().servers.directories.map(({ address }) => address);
  await eventually(() => addresses().includes(third.baseUrl), "the third directory");
  expect(network.useNetwork().servers.directories.every(({ canRemove }) => canRemove)).toBe(true);
  expect(network.useNetwork().verifier).toEqual({ name: verifier.domain, status: "connected" });
  expect(person.people.usePeople().connecting).toBe(2);

  const removal = await network.planDirectories({ remove: directories[0]?.baseUrl ?? "" });
  if (!removal.ok) throw new Error(removal.reason);
  network.changeDirectories(removal.value);
  await eventually(() => addresses().length === 2, "the new set");
  await eventually(() => person.phone.useLookup().state === "finished", "the lookup");
  expect(person.people.usePeople().connecting).toBe(2);

  // Two have to stay.
  expect(network.useNetwork().servers.directories.some(({ canRemove }) => canRemove)).toBe(false);
  const last = await network.planDirectories({ remove: third.baseUrl });
  if (last.ok) network.changeDirectories(last.value);
  await Bun.sleep(500);
  expect(addresses().length).toBe(2);
});

test("the relays of a new directory are used only after I agreed to them", async () => {
  const [person, extra] = [await newPerson(), startFakeRelay()];
  const { network } = person;
  const third = servers.startDirectory("localhost", 0, servers.config.verifier, extra.url);
  const plan = await network.planDirectories({ add: third.baseUrl });
  if (!plan.ok) throw new Error(plan.reason);
  expect(plan.value.relays).toEqual([new URL(extra.url).host]);
  await Bun.sleep(300);
  expect(extra.log).toEqual([]);
  network.changeDirectories(plan.value);
  await eventually(() => network.useNetwork().servers.directories.some(({ address }) => address === third.baseUrl), "the directory");
  person.setActive(true);
  await eventually(() => extra.log.length > 0, "a question to its relay");
  await extra.stop();
});

test("too many codes for one number are said as such, with the time to wait", async () => {
  const person = await newPerson();
  const { phone } = person;
  const send = async (number: string) => {
    const checked = await phone.checkNumber("CZ", number);
    if (!checked.ok) throw new Error(checked.reason);
    phone.sendCode(checked.value);
  };
  const problem = () => {
    const now = phone.useVerification();
    return now.step === "verified" ? null : now.problem;
  };
  for (let i = 0; i < 4; i++) {
    phone.changeNumber();
    await send("601000051");
    await eventually(() => phone.useVerification().step === "code" || problem() !== null, "an answer");
  }
  expect(problem()).toBe("too many codes");
  const now = phone.useVerification();
  expect(now.step !== "verified" && (now.sendAgainAt ?? 0)).toBeGreaterThan(Date.now() / 1000);
});

test("a directory that took too many new numbers today goes on tomorrow without another code", async () => {
  await bringPhone(await newPerson(), "601000031", "601000032, Dana");
  const late = await newPerson();
  const { phone } = late;
  await confirmPhone(late, "601000041");
  expect((await phone.typeContacts("601000032, Dana")).ok).toBe(true);
  phone.startLookup();
  const lookup = await eventually(() => {
    const now = phone.useLookup();
    return now.state === "limit reached" && now;
  }, "the limit");
  expect(lookup).toMatchObject({ done: 0, total: 1, isMine: false });
  const moreAt = lookup.moreAt ?? 0;
  expect(moreAt).toBeGreaterThan(Date.now() / 1000);

  setSystemTime((moreAt + 60) * 1000);
  phone.retryLookup();
  await eventually(() => phone.useLookup().state === "finished", "the rest");
  expect(late.people.usePeople().connecting).toBe(1);
});

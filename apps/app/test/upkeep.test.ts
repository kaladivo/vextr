import { afterAll, afterEach, beforeAll, expect, setSystemTime, test } from "bun:test";
import { bech32 } from "@scure/base";
import { createLocalSigner, DAY, KIND, nobleSecp, unixNow, type NostrEvent } from "@vextr/core";
import { startFakeRelay, type FakeRelay } from "../../../packages/core/test/net/fake-relay";
import { createClub, insideOf, publish } from "./support/offers";
import { bringPhone, confirmPhone, createPerson, eventually, lookAround, reopen, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";
import { copyOf, sync } from "./support/memory";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());
afterEach(() => setSystemTime());

const newPerson = async (config = servers.config) => {
  const person = createPerson(config);
  await lookAround(person);
  return person;
};
/** What time the clock shows also decides about renewals and downloads. */
function goTo(time: number, ...people: readonly Person[]) {
  setSystemTime(time * 1000);
  for (const person of people) person.setActive(true);
}
const isRemoval = ({ content }: NostrEvent) => content === "";
const discoveriesOf = ({ stored }: FakeRelay, pubkey: string) => [...stored.values()].filter((event) => event.kind === KIND.discovery && event.pubkey === pubkey);
const keyOf = async (person: Person, number: string) => (await insideOf(person, servers.config)).keys.discovery(`tel:+420${number}`).pk;

test("a removed number disappears from every relay, also from one that was away", async () => {
  const ana = await newPerson();
  await confirmPhone(ana, "601200011");
  const key = await keyOf(ana, "601200011");
  await eventually(() => servers.relays.every((relay) => discoveriesOf(relay, key).length === 1), "the announcement");

  const [away, ...others] = servers.relays;
  await away?.stop();
  ana.account.removePhone(ana.account.useMe().phones[0]?.id ?? "");
  await eventually(() => others.every((relay) => discoveriesOf(relay, key).every(isRemoval)), "the first removals");
  away?.restart();
  await eventually(() => servers.relays.every((relay) => discoveriesOf(relay, key).every(isRemoval)), "the last removal", 25_000);

  // Coming back the same day needs an event that is newer than the removal.
  await confirmPhone(ana, "601200011");
  await eventually(() => servers.relays.every((relay) => discoveriesOf(relay, key).some((event) => !isRemoval(event))), "the return", 25_000);
}, 60_000);

test("somebody else who confirms my number is not missed", async () => {
  const ana = await newPerson();
  await confirmPhone(ana, "601200021");
  goTo(unixNow() + DAY);
  const other = await newPerson();
  await confirmPhone(other, "601200021");
  const key = await keyOf(other, "601200021");
  await eventually(() => servers.relays.every((relay) => discoveriesOf(relay, key).length === 1), "the other announcement");

  goTo(unixNow(), ana);
  const questions = () => ana.people.usePeople().questions;
  const question = await eventually(() => questions()[0], "the question");
  expect(question).toMatchObject({ type: "confirm again", reason: "somebody else", source: "phone", value: "+420 601 200 021" });
  expect(other.people.usePeople().questions).toEqual([]);
  ana.people.answer(question.id, false);
  expect(questions()).toEqual([]);
});

test("a confirmation is renewed one at a time, and at its end the app asks", async () => {
  const ana = await newPerson();
  await confirmPhone(ana, "601200031");
  ana.phone.changeNumber();
  await confirmPhone(ana, "601200032");
  const endsOf = async () => (await insideOf(ana, servers.config)).attestations.value.map(({ attestation }) => attestation.expiresAt);
  const start = unixNow();
  const local = new Map();
  /** It renews at the start and once an hour. */
  const openAt = async (time: number) => {
    setSystemTime(time * 1000);
    const again = await reopen(ana, servers.config, { local });
    await Bun.sleep(1000);
    return again;
  };
  const before = Math.max(...(await endsOf()));
  const renewed = async () => (await endsOf()).filter((end) => end > before).length;

  await openAt(start + 320 * DAY);
  expect(await renewed()).toBe(1);
  await openAt(start + 320 * DAY + 60);
  expect(await renewed()).toBe(1);
  await openAt(start + 327 * DAY);
  expect(await renewed()).toBe(2);

  for (const day of [650, 657]) await openAt(start + day * DAY);
  const questionsOf = ({ people }: Person) => people.usePeople().questions;
  const late = await openAt(start + 700 * DAY);
  expect(questionsOf(late)).toMatchObject([{ reason: "runs out" }, { reason: "runs out" }]);
  // "Not now" helps for two weeks, and the end is a question of its own.
  for (const { id } of questionsOf(late)) late.people.answer(id, false);
  expect(questionsOf(await openAt(start + 713 * DAY))).toEqual([]);
  expect(questionsOf(await openAt(start + 715 * DAY))).toHaveLength(2);
  expect(questionsOf(await openAt(start + 740 * DAY))).toMatchObject([{ reason: "ended" }, { reason: "ended" }]);
}, 60_000);

test("what belongs to one person does not reach relays together", async () => {
  const ana = await newPerson();
  const sent = () => servers.relays[0]?.log.flatMap(({ message: [type, event] }) => (type === "EVENT" && (event as NostrEvent).kind === KIND.discovery ? [event as NostrEvent] : [])) ?? [];
  await confirmPhone(ana, "601200041");
  ana.phone.changeNumber();
  await Bun.sleep(1000);
  await confirmPhone(ana, "601200042");
  const keys = await Promise.all(["601200041", "601200042"].map((number) => keyOf(ana, number)));
  const mine = () => sent().filter(({ pubkey }) => keys.includes(pubkey));
  await eventually(() => mine().length === 2, "both events");
  const [start, local] = [unixNow(), new Map()];
  for (const day of [35, 36]) {
    const before = mine().length;
    setSystemTime((start + day * DAY) * 1000);
    await reopen(ana, servers.config, { local });
    await Bun.sleep(1500);
    expect(mine()).toHaveLength(before + 1);
  }
  expect(new Set(mine().slice(2).map(({ pubkey }) => pubkey)).size).toBe(2);
}, 30_000);

test("an offer that I ended on one phone stays ended when an old phone wakes up", async () => {
  const ana = await newPerson();
  const offer = publish(ana, "Kolo", { to: null, clubs: [createClub(ana)] });
  const [start, old] = [unixNow(), copyOf(ana.cloud)];
  goTo(start + 3 * DAY, ana);
  ana.offers.end(offer);
  goTo(start + 9 * DAY, ana);
  const other = await reopen(ana, servers.config, { cloud: old });
  await Bun.sleep(300);
  sync(ana.cloud, old);
  const statusOf = (person: Person) => {
    const page = person.offers.useMyOffer(offer);
    return page.state === "ready" && page.offer.status;
  };
  expect([ana, other].map(statusOf)).toEqual(["ended", "ended"]);
});

test("follows are loaded only when their screen opens, also from my own relays", async () => {
  const [mine, profiles] = [startFakeRelay(), startFakeRelay()];
  const config = { ...servers.config, profileRelays: [profiles.url] };
  const key = crypto.getRandomValues(new Uint8Array(32));
  const [me, friend] = [createLocalSigner(nobleSecp, key), createLocalSigner(nobleSecp, crypto.getRandomValues(new Uint8Array(32)))];
  const common = { created_at: 1_700_000_000, content: "" };
  const circles = servers.relays[0]?.url ?? "";
  profiles.store(await me.signEvent({ ...common, kind: 10002, tags: [["r", mine.url], ["r", circles, "write"], ["r", "ws://127.0.0.1:9", "read"]] }));
  mine.store(await me.signEvent({ ...common, kind: 3, tags: [["p", friend.publicKey]] }));
  const asked = () => servers.relays.some(({ log }) => JSON.stringify(log).includes(me.publicKey));

  const ana = await newPerson(config);
  ana.nostr.signInWithKey(bech32.encodeFromBytes("nsec", key));
  await eventually(() => ana.nostr.useLogin().state === "signed in", "a login");
  await Bun.sleep(500);
  expect(profiles.log).toEqual([]);
  await eventually(() => {
    const follows = ana.nostr.useFollows("");
    return follows.state === "ready" && follows.rows.length === 1;
  }, "the follows");
  // The relays with my circles must not learn my npub.
  expect(asked()).toBe(false);
  await Promise.all([mine.stop(), profiles.stop()]);
});

test("my npub stays away from an own relay that is also a profile relay", async () => {
  const shared = startFakeRelay();
  const ana = await newPerson({ ...servers.config, profileRelays: [shared.url], signerRelays: [shared.url] });
  expect((await ana.network.add("relays", shared.url)).ok).toBe(true);
  const key = crypto.getRandomValues(new Uint8Array(32));
  ana.nostr.signInWithKey(bech32.encodeFromBytes("nsec", key));
  await eventually(() => ana.nostr.useLogin().state === "signed in", "a login");
  await eventually(() => ana.nostr.useFollows("").state === "failed", "the reason");
  expect(JSON.stringify(shared.log)).not.toContain(createLocalSigner(nobleSecp, key).publicKey);
  await shared.stop();
});

test("only real people make the app ask by hash, and then my contacts are asked for apart from me", async () => {
  /** Requests by hash since the last call. */
  let read = servers.relays.map(({ log }) => log.length);
  const asked = () => {
    const found = servers.relays.flatMap(({ log }, i) => log.slice(read[i]).flatMap(({ socket, message }) => {
      const hashes = message[0] === "REQ" ? (message[2] as { "#d"?: readonly string[] })["#d"] : undefined;
      return hashes ? [{ hashes, sends: log.some((other) => other.socket === socket && other.message[0] === "EVENT" && (other.message[1] as NostrEvent).kind === KIND.wrap) }] : [];
    }));
    read = servers.relays.map(({ log }) => log.length);
    return found;
  };
  const config = { ...servers.config, maxDiscoveries: 20 };
  const junk = await Promise.all(Array.from({ length: 30 }, (_, i) =>
    createLocalSigner(nobleSecp, crypto.getRandomValues(new Uint8Array(32))).signEvent({ kind: KIND.discovery, created_at: unixNow() - i, tags: [["d", `x${i}`]], content: "{}" }),
  ));
  for (const event of junk) for (const relay of servers.relays) relay.store(event);
  const [ana, eva] = [await newPerson(config), await newPerson(config)];
  await bringPhone(ana, "601200061", "601200062, Eva");
  await bringPhone(eva, "601200062", "601200061, Ana");
  await eventually(() => [ana, eva].every((person) => person.people.usePeople().friends === 1), "a friendship");
  expect(asked()).toEqual([]);

  const cyril = await newPerson({ ...config, maxDiscoveries: 1 });
  await bringPhone(cyril, "601200063", "601200061, Ana\n601200064, Nobody");
  const { attestations } = await insideOf(cyril, servers.config);
  const own = attestations.value[0]?.attestation.hash ?? "";
  const requests = await eventually(() => {
    const found = asked();
    return found.length > 0 && found;
  }, "requests by hash");
  for (const { hashes, sends } of requests) {
    expect(sends).toBe(false);
    expect(hashes).toHaveLength(hashes.includes(own) ? 1 : 2);
  }
});

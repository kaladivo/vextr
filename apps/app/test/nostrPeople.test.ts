import { afterAll, beforeAll, expect, test } from "bun:test";
import { bech32 } from "@scure/base";
import { createLocalSigner, nobleSecp, toNpub } from "@vextr/core";
import { startFakeSigner } from "../../../packages/core/test/signer/fake-signer";
import { copyOf, sync } from "./support/memory";
import { chatOf, meet, openChat } from "./support/offers";
import { createPerson, eventually, lookAround, reopen, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

const newKey = () => crypto.getRandomValues(new Uint8Array(32));
const pubkeyOf = (key: Uint8Array) => createLocalSigner(nobleSecp, key).publicKey;

async function withKey(key: Uint8Array): Promise<Person> {
  const person = createPerson(servers.config);
  await lookAround(person);
  person.nostr.signInWithKey(bech32.encodeFromBytes("nsec", key));
  await eventually(() => person.nostr.useLogin().state === "signed in", "a login");
  return person;
}
const follow = async (key: Uint8Array, other: Uint8Array) =>
  servers.profiles.store(await createLocalSigner(nobleSecp, key).signEvent({ kind: 3, created_at: 1_700_000_000, tags: [["p", pubkeyOf(other)]], content: "" }));
const rowOf = ({ nostr }: Person) => {
  const follows = nostr.useFollows("");
  return follows.state === "ready" ? follows.rows[0] : undefined;
};
async function choose(person: Person) {
  const { id } = await eventually(() => rowOf(person), "the person I follow");
  person.nostr.choose([id], true);
}

test("a friend whom I removed can be chosen again", async () => {
  const [a, b] = [newKey(), newKey()];
  await Promise.all([follow(a, b), follow(b, a)]);
  const [ana, ben] = await Promise.all([withKey(a), withKey(b)]);
  for (const person of [ana, ben]) {
    await choose(person);
    expect((await person.nostr.addChosen()).ok).toBe(true);
  }
  const areFriends = () => [ana, ben].every((person) => rowOf(person)?.isFriend);
  await eventually(areFriends, "a friendship");

  ana.people.remove(ana.people.useFriends("")[0]?.id ?? "");
  expect(rowOf(ana)).toMatchObject({ isAdded: false, isFriend: false });
  await choose(ana);
  expect((await ana.nostr.addChosen()).ok).toBe(true);
  await eventually(areFriends, "the friendship again");

  ana.people.block(ana.people.useFriends("")[0]?.id ?? "");
  expect(ana.nostr.useFollows("")).toMatchObject({ state: "ready", rows: [] });
}, 20_000);

test("somebody chosen here who became a friend on another device is not chosen any more", async () => {
  const [a, b] = [newKey(), newKey()];
  await Promise.all([follow(a, b), follow(b, a)]);
  const [ana, ben] = await Promise.all([withKey(a), withKey(b)]);
  const tablet = await reopen(ana, servers.config, { cloud: copyOf(ana.cloud) });
  await choose(ana);
  expect(ana.nostr.useFollows("")).toMatchObject({ chosen: 1 });

  for (const person of [tablet, ben]) {
    await choose(person);
    expect((await person.nostr.addChosen()).ok).toBe(true);
  }
  await eventually(() => rowOf(tablet)?.isFriend, "a friendship on the tablet");
  sync(tablet.cloud, ana.cloud);
  await eventually(() => rowOf(ana)?.isFriend, "the friendship here");
  expect(ana.nostr.useFollows("")).toMatchObject({ chosen: 0 });
  expect(await ana.nostr.addChosen()).toEqual({ ok: false, reason: "nobody chosen" });

  ana.people.block(ana.people.useFriends("")[0]?.id ?? "");
  expect(ana.nostr.useFollows("")).toMatchObject({ rows: [], chosen: 0 });
}, 20_000);

test("people whose lookup was interrupted are looked up after a restart", async () => {
  const [a, b] = [newKey(), newKey()];
  await Promise.all([follow(a, b), follow(b, a)]);
  const [ana, ben] = await Promise.all([withKey(a), withKey(b)]);
  await choose(ben);
  expect((await ben.nostr.addChosen()).ok).toBe(true);
  await choose(ana);
  void ana.nostr.addChosen();
  const again = await reopen(ana, servers.config, { cloud: copyOf(ana.cloud) });
  await eventually(() => rowOf(again)?.isFriend, "a friendship");
}, 20_000);

test("a revealed npub is proven, and is sent only when the signer agrees", async () => {
  let isAllowed = true;
  const app = await startFakeSigner(servers.profiles, ({ method }) => (method === "nip44_encrypt" && !isAllowed ? { error: "no" } : undefined));
  const [ana, ben] = [createPerson(servers.config), createPerson(servers.config)];
  await Promise.all([lookAround(ana), lookAround(ben)]);
  const key = newKey();
  ana.nostr.signInWithKey(bech32.encodeFromBytes("nsec", key));
  ben.nostr.connectSignerLink(app.bunker("s"));
  await eventually(() => [ana, ben].every(({ nostr }) => nostr.useLogin().state === "signed in"), "both logins");
  await meet(ana, ben);
  const chat = await openChat(ana, ben);

  expect(ana.reveal.ask(chat, ["npub"]).ok).toBe(true);
  const question = await eventually(() => {
    const found = chatOf(ben, chat)?.reveal.question;
    return found?.state === "they asked" && found;
  }, "the question");
  isAllowed = false;
  expect(await ben.reveal.accept(chat, question.id)).toEqual({ ok: false, reason: "signer refused" });
  expect(chatOf(ben, chat)?.reveal.sent).toEqual([]);
  isAllowed = true;
  expect(await ben.reveal.accept(chat, question.id)).toEqual({ ok: true, value: undefined });

  const npubSeenBy = (person: typeof ana) => eventually(() => chatOf(person, chat)?.reveal.theirs?.npub, "their npub");
  expect(await npubSeenBy(ana)).toEqual({ npub: toNpub(pubkeyOf(app.userKey)), verified: true });
  expect(await npubSeenBy(ben)).toEqual({ npub: toNpub(pubkeyOf(key)), verified: true });
  app.close();
}, 20_000);

test("allowing a Nostr picture does not allow the next URL from the same server", async () => {
  const [a, b] = [newKey(), newKey()];
  const signer = createLocalSigner(nobleSecp, b);
  const publish = async (picture: string, at: number) =>
    servers.profiles.store(await signer.signEvent({ kind: 0, created_at: at, tags: [], content: JSON.stringify({ name: "Ben", picture }) }));
  await follow(a, b);
  const first = "https://photos.example/ben";
  const next = "https://photos.example/new";
  await publish(first, 1_700_000_000);
  const ana = await withKey(a);
  const { id } = await eventually(() => rowOf(ana), "Ben");
  const pending = () => ana.photos.usePendingPictures([id]);
  await eventually(() => pending()[0] === first, "a picture to ask about");
  expect(ana.photos.useContactPicture(id)).toBeNull();
  ana.photos.allowPictures(pending());
  expect(pending()).toEqual([]);
  await publish(next, 1_700_000_001);
  ana.nostr.retryFollows();
  await eventually(() => pending()[0] === next, "a new picture to ask about");
});

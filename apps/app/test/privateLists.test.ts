import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { bech32 } from "@scure/base";
import { createLocalSigner, nobleSecp, type Signer, type Tag } from "@vextr/core";
import { startFakeRelay, type FakeRelay } from "../../../packages/core/test/net/fake-relay";
import { startFakeSigner } from "../../../packages/core/test/signer/fake-signer";
import type { Config } from "@/engine/config";
import { createPerson, eventually, lookAround, reopen, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());
afterEach(() => void Reflect.deleteProperty(globalThis, "nostr"));

const newKey = () => crypto.getRandomValues(new Uint8Array(32));
const newSigner = (key: Uint8Array = newKey()) => createLocalSigner(nobleSecp, key);
const members = (...people: readonly Signer[]) => people.map(({ publicKey }) => ["p", publicKey]);

type List = { readonly d: string; readonly title?: string; readonly at?: number; readonly open?: readonly Tag[]; readonly hidden?: readonly Tag[]; readonly content?: string };

/** As Linky does it: the tags encrypted to oneself. */
async function publishList(relay: FakeRelay, author: Signer, { d, title = "Contacts", at = 1_700_000_000, open = [], hidden, content = "" }: List) {
  const text = hidden ? await author.nip44Encrypt(author.publicKey, JSON.stringify(hidden)) : content;
  const event = await author.signEvent({ kind: 30000, created_at: at, tags: [["d", d], ["title", title], ...open], content: text });
  relay.store(event);
  return event;
}
const follow = async (author: Signer, tags: readonly Tag[]) => servers.profiles.store(await author.signEvent({ kind: 3, created_at: 1_700_000_000, tags, content: "" }));
async function named(name: string) {
  const person = newSigner();
  servers.profiles.store(await person.signEvent({ kind: 0, created_at: 1_700_000_000, tags: [], content: JSON.stringify({ name }) }));
  return person;
}

async function newPerson(connect: (person: Person) => void, config: Config = servers.config) {
  const person = createPerson(config);
  await lookAround(person);
  connect(person);
  await eventually(() => person.nostr.useLogin().state === "signed in", "a login");
  return person;
}
const withKey = (key: Uint8Array) => newPerson(({ nostr }) => nostr.signInWithKey(bech32.encodeFromBytes("nsec", key)));

/** Opens the page. */
const namesOn = ({ nostr }: Person) => {
  const follows = nostr.useFollows("");
  return follows.state === "ready" ? follows.rows.map(({ name }) => name) : follows.state;
};
const shows = (person: Person, what: ReturnType<typeof namesOn>) => eventually(() => Bun.deepEquals(namesOn(person), what), `${what}, only ${namesOn(person)}`);
const isKnownTo = (relay: FakeRelay, { publicKey }: Signer) => JSON.stringify(relay.log).includes(publicKey);

/** `answer` replaces what `window.nostr` does when it should decrypt. */
function installExtension(answer: (decrypt: () => Promise<string>) => Promise<string>) {
  const signer = newSigner();
  const asked: string[] = [];
  Reflect.set(globalThis, "nostr", {
    getPublicKey: async () => signer.publicKey,
    signEvent: signer.signEvent,
    nip44: {
      encrypt: signer.nip44Encrypt,
      decrypt(peer: string, payload: string) {
        asked.push(payload);
        return answer(() => signer.nip44Decrypt(peer, payload));
      },
    },
  });
  return { signer, asked };
}

test("public follows and all private lists are one list of people", async () => {
  const key = newKey();
  const me = newSigner(key);
  const [ana, ben, cyril, dana, eva] = [await named("Ana"), await named("Ben"), await named("Cyril"), await named("Dana"), await named("Eva")];
  const stranger = newSigner();
  await follow(me, members(ana, ben));
  await publishList(servers.profiles, me, { d: "x", hidden: members(eva), at: 1 });
  await publishList(servers.profiles, me, { d: "x", hidden: [...members(ben, cyril, me), ["p", "nonsense"], ["p", stranger.publicKey, "", "Soused"]], at: 2 });
  await publishList(servers.profiles, me, { d: "x-1", title: "Contacts 2", open: members(dana), hidden: members(ana) });
  await publishList(servers.profiles, me, { d: "mute", hidden: members(eva) });
  await publishList(servers.profiles, me, { d: "y", hidden: [["title", "Blocked"], ...members(eva)] });
  const other = newSigner();
  await publishList(servers.profiles, other, { d: "x", open: members(eva), at: 3 });

  const person = await withKey(key);
  await shows(person, ["Ana", "Ben", "Cyril", "Dana", "Soused"]);
  await eventually(() => person.nostr.usePrivateLists().access === "open", "opened lists");

  // Who is only in a private list is not asked for where my npub is.
  const socketsOf = ({ publicKey }: Signer) => new Set(servers.profiles.log.filter(({ message }) => message[0] === "REQ" && JSON.stringify(message).includes(publicKey)).map(({ socket }) => socket));
  expect(socketsOf(me).isDisjointFrom(socketsOf(cyril))).toBe(true);
  expect(socketsOf(ana)).toEqual(socketsOf(me));
});

test("only private lists, and lists that nobody can read", async () => {
  const key = newKey();
  const me = newSigner(key);
  const ana = await named("Ana");
  await publishList(servers.profiles, me, { d: "a", hidden: members(ana) });
  const payload = await me.nip44Encrypt(me.publicKey, "x");
  await publishList(servers.profiles, me, { d: "b", content: `${payload.slice(0, -8)}AAAAAAA=` });
  await publishList(servers.profiles, me, { d: "c", content: await me.nip44Encrypt(me.publicKey, '{"not": "tags"}') });
  await publishList(servers.profiles, me, { d: "d", content: "[[]]" });
  const person = await withKey(key);
  await shows(person, ["Ana"]);
  await eventually(() => person.nostr.usePrivateLists().access === "open", "opened lists");
});

test("a signer that refuses hides nobody, and is asked again only when I want it", async () => {
  let refuses = true;
  const { signer, asked } = installExtension((decrypt) => (refuses ? Promise.reject(new Error("no")) : decrypt()));
  const [ana, ben] = [await named("Ana"), await named("Ben")];
  await follow(signer, members(ana));
  const [hidden] = await Promise.all([
    publishList(servers.profiles, signer, { d: "a", hidden: members(ben) }),
    publishList(servers.profiles, signer, { d: "b", content: "bm90IGEgcGF5bG9hZA==?iv=AAAA" }),
  ]);
  const person = await newPerson(({ nostr }) => nostr.startExtension());
  await Bun.sleep(300);
  expect(asked).toEqual([]);
  await shows(person, ["Ana"]);
  await eventually(() => person.nostr.usePrivateLists().access === "not opened", "the problem");
  expect(namesOn(person)).toEqual(["Ana"]);
  expect(asked).toEqual([hidden.content]);

  refuses = false;
  person.nostr.openPrivateLists();
  await shows(person, ["Ana", "Ben"]);
  expect(person.nostr.usePrivateLists().access).toBe("open");
});

test("a silent signer does not hold up public follows, and nobody is asked about every list", async () => {
  const { signer, asked } = installExtension(() => new Promise(() => {}));
  await follow(signer, members(await named("Ana")));
  for (const d of ["a", "b", "c"]) await publishList(servers.profiles, signer, { d, hidden: members(await named("Ben")) });
  const person = await newPerson(({ nostr }) => nostr.startExtension(), { ...servers.config, extensionTimeout: 1500 });
  await shows(person, ["Ana"]);
  expect(person.nostr.usePrivateLists().access).toBe("opening");
  await eventually(() => person.nostr.usePrivateLists().access === "not opened", "the end of waiting");
  expect(asked.length).toBe(1);
});

test("a signer app opens private lists, too", async () => {
  let knowsNip44 = false;
  const app = await startFakeSigner(servers.profiles, ({ method }) => (method === "nip44_decrypt" && !knowsNip44 ? { error: "unknown method" } : undefined));
  const me = newSigner(app.userKey);
  await publishList(servers.profiles, me, { d: "a", hidden: members(await named("Ana")) });
  const person = await newPerson(({ nostr }) => nostr.connectSignerLink(app.bunker("s")));
  await shows(person, "none");
  expect(person.nostr.usePrivateLists().access).toBe("not opened");
  knowsNip44 = true;
  person.nostr.openPrivateLists();
  await shows(person, ["Ana"]);
  app.close();
});

test("the relays of Linky hear of my npub only after I say so, on a connection of its own", async () => {
  const key = newKey();
  const me = newSigner(key);
  const [, linky, otherLinky] = servers.relays as [FakeRelay, FakeRelay, FakeRelay];
  const ben = await named("Ben");
  await publishList(linky, me, { d: "a", hidden: members(newSigner()), at: 1 });
  await publishList(otherLinky, me, { d: "a", hidden: members(ben), at: 2 });
  const person = await withKey(key);
  await shows(person, "none");
  await Bun.sleep(300);
  expect(servers.relays.some((relay) => isKnownTo(relay, me))).toBe(false);
  expect(person.nostr.usePrivateLists().linky).toBe("not asked");

  person.nostr.findLinkyContacts();
  expect(person.nostr.usePrivateLists().linky).toBe("searching");
  await shows(person, ["Ben"]);
  await eventually(() => person.nostr.usePrivateLists().linky === "found", "the result");
  expect(servers.relays.map((relay) => isKnownTo(relay, me))).toEqual([false, true, true]);
  for (const relay of [linky, otherLinky]) {
    const { socket } = relay.log.find(({ message }) => JSON.stringify(message).includes(me.publicKey)) ?? {};
    const sent = relay.log.filter((entry) => entry.socket === socket && entry.message[0] !== "CLOSE").map(({ message }) => message);
    for (const message of sent) expect(message).toMatchObject(["REQ", expect.any(String), { kinds: [30000], authors: [me.publicKey] }]);
    expect(isKnownTo(relay, ben)).toBe(false);
  }
});

test("an emptied Linky list, and relays that do not answer", async () => {
  const key = newKey();
  const me = newSigner(key);
  const ana = await named("Ana");
  await follow(me, members(ana));
  const [, linky, otherLinky] = servers.relays as [FakeRelay, FakeRelay, FakeRelay];
  await publishList(linky, me, { d: "a", hidden: members(newSigner()), at: 1 });
  await publishList(otherLinky, me, { d: "a", hidden: [], at: 2 });
  const person = await withKey(key);
  await shows(person, ["Ana"]);
  person.nostr.findLinkyContacts();
  await eventually(() => person.nostr.usePrivateLists().linky === "nothing found", "the result");
  expect(namesOn(person)).toEqual(["Ana"]);
  await publishList(linky, me, { d: "a", hidden: members(await named("Ben")), at: 3 });
  person.nostr.findLinkyContacts();
  await shows(person, ["Ana", "Ben"]);

  const again = await newPerson(({ nostr }) => nostr.signInWithKey(bech32.encodeFromBytes("nsec", key)), { ...servers.config, linkyRelays: ["ws://127.0.0.1:9"] });
  await shows(again, ["Ana"]);
  again.nostr.findLinkyContacts();
  await eventually(() => again.nostr.usePrivateLists().linky === "no answer", "the problem", 25_000);
}, 40_000);

test("a relay with my circles stays unasked when my relay list names it by another path", async () => {
  const key = newKey();
  const me = newSigner(key);
  const [, linky] = servers.relays as [FakeRelay, FakeRelay];
  servers.profiles.store(await me.signEvent({ kind: 10002, created_at: 1_700_000_000, tags: [["r", `${linky.url}/inbox`]], content: "" }));
  await follow(me, members(await named("Ana")));
  await shows(await withKey(key), ["Ana"]);
  expect(isKnownTo(linky, me)).toBe(false);
});

test("many lists do not push out public follows", async () => {
  const key = newKey();
  const me = newSigner(key);
  await follow(me, members(await named("Ana")));
  for (let i = 0; i < 100; i++) await publishList(servers.profiles, me, { d: `list ${i}`, at: i + 1 });
  await shows(await withKey(key), ["Ana"]);
});

test("after a restart an extension is asked for the key once, and one that is silent hides nobody", async () => {
  const { signer, asked: decrypted } = installExtension((decrypt) => decrypt());
  await follow(signer, members(await named("Ana")));
  await publishList(servers.profiles, signer, { d: "a", hidden: members(await named("Ben")) });
  const config = { ...servers.config, extensionTimeout: 1500 };
  const person = await newPerson(({ nostr }) => nostr.startExtension(), config);
  let asked = 0;
  const answerKey = (answer: () => Promise<string>) =>
    Reflect.set(Reflect.get(globalThis, "nostr") as object, "getPublicKey", () => {
      asked++;
      return answer();
    });

  answerKey(() => Bun.sleep(1000).then(() => signer.publicKey));
  await shows(await reopen(person, config), ["Ana", "Ben"]);
  expect(asked).toBe(1);

  answerKey(() => new Promise(() => {}));
  const again = await reopen(person, config);
  await shows(again, ["Ana"]);
  await eventually(() => again.nostr.usePrivateLists().access === "not opened", "the end of waiting");
  expect(asked).toBe(2);

  // Another account in the extension could not open my lists, so it is not asked to.
  const other = newSigner();
  answerKey(async () => other.publicKey);
  again.nostr.openPrivateLists();
  await eventually(() => asked === 3 && again.nostr.usePrivateLists().access === "not opened", "no signer of mine");
  expect(decrypted.length).toBe(1);
  answerKey(async () => signer.publicKey);
  again.nostr.openPrivateLists();
  await shows(again, ["Ana", "Ben"]);
});

test("people appear although relays are silent, and somebody whom no relay answers can try again", async () => {
  const [silent, dead] = [startFakeRelay({ onReq: () => true }), startFakeRelay()];
  await dead.stop();
  const key = newKey();
  const strangers = Array.from({ length: 450 }, (_, i) => ["p", String(i).padStart(64, "0")]);
  await follow(newSigner(key), [...strangers, ...members(await named("Ana"))]);
  const signIn = (profileRelays: readonly string[]) => newPerson(({ nostr }) => nostr.signInWithKey(bech32.encodeFromBytes("nsec", key)), { ...servers.config, profileRelays });
  const [mine, unanswered] = await Promise.all([signIn([silent.url, dead.url, servers.profiles.url]), signIn([silent.url, dead.url])]);
  namesOn(unanswered);
  await eventually(() => namesOn(mine).length === 451 && namesOn(mine).includes("Ana"), "everybody", 6000);
  await eventually(() => namesOn(unanswered) === "failed", "the reason", 12_000);
  unanswered.nostr.retryFollows();
  expect(namesOn(unanswered)).toBe("loading");
  await silent.stop();
}, 20_000);

test("one silent relay costs little, and only those without a name are asked for at the next one", async () => {
  const [silent, own] = [startFakeRelay({ onReq: () => true }), startFakeRelay()];
  const second = startFakeRelay();
  const key = newKey();
  const me = newSigner(key);
  const [ana, ben] = [await named("Ana"), newSigner()];
  second.store(await ben.signEvent({ kind: 0, created_at: 1, tags: [], content: JSON.stringify({ name: "Ben" }) }));
  servers.profiles.store(await me.signEvent({ kind: 10002, created_at: 1, tags: [["r", own.url]], content: "" }));
  own.store(await me.signEvent({ kind: 3, created_at: 1_700_000_001, tags: members(ana, ben), content: "" }));
  await follow(me, members(ana));
  const signIn = (profileRelays: readonly string[]) => newPerson(({ nostr }) => nostr.signInWithKey(` ${bech32.encodeFromBytes("nsec", key).replace("1", "1 \n")}`), { ...servers.config, profileRelays });

  const person = await signIn([servers.profiles.url, second.url]);
  await shows(person, ["Ana", "Ben"]);
  expect(isKnownTo(second, ben)).toBe(true);
  expect(second.requests().some(({ kinds, authors }) => kinds?.includes(0) && authors?.includes(ana.publicKey))).toBe(false);

  const other = await signIn([silent.url, servers.profiles.url]);
  namesOn(other);
  await eventually(() => namesOn(other).includes("Ana"), "her", 5000);
  await Promise.all([silent, own, second].map((relay) => relay.stop()));
}, 15_000);

test("adding people does not wait for a silent relay, and they are not chosen again", async () => {
  const silent = startFakeRelay({ onReq: () => true });
  const inbox = [silent.url, ...servers.config.roles.inbox.slice(1)];
  const config = { ...servers.config, roles: { ...servers.config.roles, inbox } };
  const key = newKey();
  await follow(newSigner(key), members(await named("Ana"), await named("Ben")));
  const person = await newPerson(({ nostr }) => nostr.signInWithKey(bech32.encodeFromBytes("nsec", key)), config);
  await shows(person, ["Ana", "Ben"]);
  const follows = () => {
    const now = person.nostr.useFollows("");
    if (now.state !== "ready") throw new Error(now.state);
    return now;
  };
  person.nostr.choose([follows().rows[0]?.id ?? ""], true);
  expect(follows()).toMatchObject({ chosen: 1, rows: [{ chosen: true, isAdded: false }, { chosen: false, isAdded: false }] });
  const started = performance.now();
  expect(await person.nostr.addChosen()).toEqual({ ok: true, value: { onVextr: 0, others: 1 } });
  expect(performance.now() - started).toBeLessThan(5000);
  expect(follows()).toMatchObject({ chosen: 0, rows: [{ chosen: false, isAdded: true }, { chosen: false, isAdded: false }] });
  await silent.stop();
}, 15_000);

test("another device of mine says that it has no signer, until I connect it there, and keeps no key after I disconnect", async () => {
  const key = newKey();
  const me = newSigner(key);
  await follow(me, members(await named("Ana")));
  await publishList(servers.profiles, me, { d: "a", hidden: members(await named("Ben")) });
  const nsec = bech32.encodeFromBytes("nsec", key);
  const person = await withKey(key);
  await shows(person, ["Ana", "Ben"]);

  const root = person.secrets.get("vextr.root") ?? "";
  const other = createPerson(servers.config, { cloud: person.cloud, secrets: new Map([["vextr.root", root]]) });
  await eventually(() => {
    const now = other.session.useSession();
    if (now.state === "restoring" && now.step.type !== "searching") other.session.finishRestore();
    return now.state === "ready";
  }, "the same account");
  await shows(other, ["Ana"]);
  await eventually(() => other.nostr.usePrivateLists().access === "elsewhere", "the reason");
  expect(other.account.useMe().nostr).toMatchObject({ isReachable: false, isElsewhere: true });
  other.nostr.signOut();
  await eventually(() => other.nostr.useLogin().state === "signed out", "a logout");
  other.nostr.signInWithKey(nsec);
  await eventually(() => other.nostr.useLogin().state === "signed in", "a login");
  await shows(other, ["Ana", "Ben"]);

  other.nostr.signOut();
  await eventually(() => !other.secrets.has("vextr.signer"), "no key");
  expect(person.secrets.has("vextr.signer")).toBe(true);
  await reopen(person, servers.config);
  await eventually(() => !person.secrets.has("vextr.signer"), "no key on the first device");
});

test("an extension that arrives after the page is found", async () => {
  const person = createPerson(servers.config);
  await lookAround(person);
  expect(person.nostr.useLogin()).toMatchObject({ extension: "missing" });
  installExtension((decrypt) => decrypt());
  await eventually(() => Bun.deepMatch({ extension: "ready" }, person.nostr.useLogin()), "the extension");
});

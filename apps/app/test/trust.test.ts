import { afterAll, beforeAll, expect, test } from "bun:test";
import { signal } from "@preact/signals-core";
import { chatWrap, DAY, friendWrap, KIND, newChatMessage, unixNow, type ChatContent, type MediaFile } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import { startFakeRelay } from "../../../packages/core/test/net/fake-relay";
import { newKey } from "../../../packages/core/test/net/helpers";
import type { Database } from "@/engine/storage/database";
import { createMemoryCloud } from "./support/memory";
import { ask, chatOf, forge, insideOf, meet, offersFor, openChat, publish, titles } from "./support/offers";
import { bringPhone, confirmPhone, createPerson, eventually, lookAround, recoveryKeyOf, type Person } from "./support/person";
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
const friendsOf = (person: Person) => person.people.useFriends("").map(({ name }) => name);
const isFriendOf = (person: Person, name: string) => () => person.people.useFriends("").some((friend) => friend.name === name && !friend.isWaiting);
const nothing = { name: null, photo: null, phone: null, npub: null };
const messagesOf = async (person: Person) => [...(await insideOf(person, servers.config)).tables.message.rows().values()].map(({ message }) => message);

test("a removed friend from my contacts gets no offers for friends of friends either", async () => {
  const [ana, eva] = [await newPerson(), await newPerson()];
  await Promise.all([bringPhone(ana, "601100011", "601100012, Eva"), bringPhone(eva, "601100012", "601100011, Ana")]);
  await eventually(isFriendOf(ana, "Eva"), "a friendship by number");
  publish(ana, "Dřív", { to: "friends of friends" });
  await eventually(() => titles(eva).includes("Dřív"), "the first offer");
  ana.people.remove(ana.people.useFriends("")[0]?.id ?? "");
  await eventually(() => titles(eva).length === 0, "the offer moves away");
  publish(ana, "Potom", { to: "friends of friends" });
  await Bun.sleep(1500);
  expect(titles(eva)).toEqual([]);
});

test("nobody becomes a friend by claiming a number, and a no ends the question", async () => {
  const [ana, mallory, eva] = [await newPerson(), await newPerson(), await newPerson()];
  await Promise.all([bringPhone(ana, "601100021", "601100022, Eva"), bringPhone(eva, "601100022", "601100021, Ana")]);
  await eventually(isFriendOf(ana, "Eva"), "a friendship by number");
  await meet(ana, mallory, { host: "Ana", guest: "Mallory" });
  ana.account.setName("Ana");
  const chat = await openChat(ana, mallory);
  /** The id of my next question, once it has arrived. */
  const askName = async () => {
    const asks = async () => (await messagesOf(mallory)).filter(({ type }) => type === "reveal-ask");
    const before = (await asks()).length;
    ana.reveal.ask(chat, ["name"]);
    for (;;) {
      const now = await asks();
      if (now.length > before) return now.at(-1)?.id ?? "";
      await Bun.sleep(50);
    }
  };
  const claim = (re: string): ChatContent => ({ type: "reveal-ok", re, reveal: { values: { ...nothing, name: "Milan", phone: "tel:+420601100022" }, proofs: [], attestation: null } });

  const first = await askName();
  await forge(mallory, servers, chat, [{ type: "reveal-no", re: first }]);
  await eventually(() => chatOf(ana, chat)?.reveal.question.state === "they declined", "the no");
  await forge(mallory, servers, chat, [claim(first)]);
  await Bun.sleep(1000);
  expect(chatOf(ana, chat)?.reveal).toMatchObject({ question: { state: "they declined" }, sent: [], theirs: null });

  await forge(mallory, servers, chat, [claim(await askName())]);
  await eventually(() => chatOf(ana, chat)?.reveal.theirs, "the claim");
  expect(chatOf(ana, chat)?.reveal).toMatchObject({ theirs: { phone: { verified: false } }, friendship: "needs phone or npub" });
  expect(ana.reveal.addAsFriend(chat, "Milan")).toEqual({ ok: false, reason: "needs phone or npub" });
  expect(friendsOf(ana)).toEqual(["Eva", "Mallory"]);
});

test("a friend by QR code can be left out of my offers", async () => {
  const [ana, eva, petr] = [await newPerson(), await newPerson(), await newPerson()];
  await meet(ana, eva, { host: "Ana", guest: "Eva" });
  await meet(ana, petr, { host: "Ana", guest: "Petr" });
  const [evaRow] = ana.people.useFriends("Eva");
  ana.people.leaveOut(evaRow?.id ?? "", true);
  expect(ana.offers.useAudience()).toMatchObject({ friends: 1, leftOut: [{ name: "Eva" }] });
  publish(ana, "Bez Evy", { to: "friends" });
  await eventually(() => titles(petr).includes("Bez Evy"), "the offer for the other friend");
  expect(titles(eva)).toEqual([]);
  ana.people.leaveOut(evaRow?.id ?? "", false);
  expect(ana.offers.useAudience()).toMatchObject({ friends: 2, leftOut: [] });
});

test("adding one person looks up nobody else", async () => {
  const [ana, cyril] = [await newPerson(), await newPerson()];
  await Promise.all([confirmPhone(ana, "601100031"), confirmPhone(cyril, "601100032")]);
  expect((await ana.phone.typeContacts("601100033, Šéf")).ok).toBe(true);
  await meet(ana, cyril, { host: "Ana", guest: "C" });
  const chat = await openChat(ana, cyril);
  ana.reveal.ask(chat, ["phone"]);
  const question = await eventually(() => {
    const found = chatOf(cyril, chat)?.reveal.question;
    return found?.state === "they asked" && found;
  }, "a question");
  await cyril.reveal.accept(chat, question.id);
  await eventually(() => chatOf(ana, chat)?.reveal.friendship === "possible", "a proven number");
  expect(ana.reveal.addAsFriend(chat, "Cyril").ok).toBe(true);
  const { tables } = await insideOf(ana, servers.config);
  const lookedUp = async () => [...(await insideOf(ana, servers.config)).tables.contact.rows().values()].filter(({ outputs }) => outputs).map(({ name }) => name);
  await eventually(() => friendsOf(ana).includes("Cyril"), "Cyril is found by his number");
  expect(tables.contact.rows().size).toBe(2);
  expect(await lookedUp()).toEqual(["Cyril"]);
});

test("only friends learn about a relay of my own", async () => {
  const own = startFakeRelay();
  // Everyone who can read an offer there could delete it, so it fits only my own messages.
  const inbox = startFakeRelay({ recipientDeletes: true });
  const forever = startFakeRelay({ info: { name: "keeps everything", supported_nips: [1] } });
  const [ana, eva, cyril] = [await newPerson(), await newPerson(), await newPerson()];
  await confirmPhone(ana, "601100041");
  for (const { url } of [own, inbox]) expect((await ana.network.add("relays", url)).ok).toBe(true);
  expect(await ana.network.add("relays", forever.url)).toEqual({ ok: false, reason: "unsupported" });
  await meet(eva, ana, { host: "Eva", guest: "Ana" });
  await meet(eva, cyril, { host: "Eva", guest: "Cyril" });
  const created = ana.clubs.create("Cyklisti");
  if (!created.ok) throw new Error(created.reason);
  publish(ana, "Kolo", { to: "friends of friends" });
  const offer = await eventually(() => offersFor(cyril)[0], "the offer");
  expect(cyril.market.request(offer.id, "Ahoj").ok).toBe(true);
  await eventually(() => ana.chats.useChats("").requests.length === 1, "the request");

  const { tables, friends, myRelays } = await insideOf(ana, servers.config);
  const { tables: theirs } = await insideOf(cyril, servers.config);
  const named = [
    ...[...tables.offer.rows().values()].flatMap((row) => row.offer.relays),
    ...[...tables.generation.rows().values(), ...tables.club.rows().values(), ...theirs.chat.rows().values()].flatMap(({ relays }) => relays),
    ...servers.relays.flatMap(({ stored }) => [...stored.values()].filter(({ kind }) => kind === KIND.discovery).flatMap(({ tags }) => tags.flat())),
  ];
  expect(named).toContain(servers.config.roles.market[0] ?? "");
  expect(named).not.toContain(own.url);
  expect(named).not.toContain(inbox.url);
  expect(myRelays.value).toContain(own.url);
  expect(myRelays.value).not.toContain(inbox.url);
  expect(friends.value).toHaveLength(1);
  const { friends: known } = await insideOf(eva, servers.config);
  expect(known.value.some(({ relays }) => relays.includes(own.url) && relays.includes(inbox.url))).toBe(true);
  await Promise.all([own, inbox, forever].map((relay) => relay.stop()));
});

test("only somebody who asked can write to an offer, and not too much", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  await meet(host, guest);
  const chat = await ask(host, guest);
  const { tables } = await insideOf(host, servers.config);
  const offer = tables.chat.get(chat)?.offer ?? "";
  await host.account.setNotifications(true);
  host.setActive(false);
  const [me, before] = [newKey(), host.cloud.shared.get("message")?.size ?? 0];
  const pair = { offer, request: me.pk };
  for (const text of ["Spam", "Spam 2"]) {
    const message = newChatMessage({ type: "text", text, re: null }, { me: me.pk, pair, known: [], now: unixNow() });
    servers.relays[0]?.store(chatWrap(secp, message, me, pair, unixNow()));
  }
  await Bun.sleep(700);
  expect(host.cloud.shared.get("message")?.size).toBe(before);
  expect(host.shown).toEqual([]);

  const request = chatOf(host, chat) && [...tables.message.rows().values()][0]?.message.id;
  await forge(guest, servers, chat, [{ type: "accept", re: request ?? "" }, ...Array.from({ length: 40 }, (_, i) => ({ type: "text", text: `${i}`, re: null }) as const)]);
  await Bun.sleep(1000);
  expect(host.cloud.shared.get("message")?.size).toBe(20);
});

test("a message that comes before its request is shown when the request is there", async () => {
  const [first, guest] = [await newPerson(), await newPerson()];
  await meet(first, guest);
  publish(first, "Kolo", { to: "friends" });
  const offer = await eventually(() => offersFor(guest)[0], "the offer");
  await eventually(() => first.offers.useMyOffers().active[0]?.publishing.state === "sent", "the offer is sent");
  first.setActive(false);
  const recoveryKey = recoveryKeyOf(first);
  // The device that reads these messages starts later, so the relays decide what it gets first.
  const cloud = createMemoryCloud();
  for (const [name, rows] of first.cloud.shared) cloud.shared.set(name, new Map(rows));

  const wrapsNow = () => new Set(servers.relays.flatMap(({ stored }) => [...stored.keys()]));
  const before = wrapsNow();
  const asked = guest.market.request(offer.id, "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  await eventually(() => chatOf(guest, asked.value)?.phase.type === "asked them" && wrapsNow().size > before.size, "the request is sent");
  await Bun.sleep(300);
  const requests = servers.relays.map(({ stored }) => [...stored.values()].filter(({ id }) => !before.has(id)));
  for (const [i, wraps] of requests.entries()) for (const { id } of wraps) servers.relays[i]?.stored.delete(id);
  await forge(guest, servers, asked.value, [{ type: "text", text: "Ještě něco", re: null }]);

  const host = createPerson(servers.config, { cloud });
  await eventually(() => host.session.useSession().state === "none", "no account");
  await host.session.restore(recoveryKey);
  await eventually(() => {
    const now = host.session.useSession();
    return now.state === "restoring" && now.step.type === "found";
  }, "the account");
  host.session.finishRestore();
  await Bun.sleep(3000);
  expect(host.chats.useMessages(asked.value)).toEqual([]);
  for (const [i, wraps] of requests.entries()) for (const wrap of wraps) servers.relays[i]?.store(wrap);
  await eventually(() => host.chats.useMessages(asked.value).length === 2, "both messages");
}, 30_000);

test("blocking somebody stops an answer that waits for a connection", async () => {
  const [ana, mallory] = [await newPerson(), await newPerson()];
  await meet(ana, mallory);
  ana.account.setName("Ana");
  mallory.account.setName("Mallory");
  const chat = await openChat(ana, mallory);
  mallory.reveal.ask(chat, ["name"]);
  const question = await eventually(() => {
    const found = chatOf(ana, chat)?.reveal.question;
    return found?.state === "they asked" && found;
  }, "a question");
  await Promise.all(servers.relays.map((relay) => relay.stop()));
  await eventually(() => ana.app.useStatus().offline, "offline", 9000);
  expect((await ana.reveal.accept(chat, question.id)).ok).toBe(true);
  ana.chats.block(chat);
  for (const relay of servers.relays) relay.restart();
  for (const person of [ana, mallory]) person.app.retryConnection();
  await eventually(() => chatOf(mallory, chat)?.phase.type === "left", "the end of the chat", 25_000);
  expect((await messagesOf(mallory)).filter(({ type }) => type === "reveal-ok")).toEqual([]);
  expect(chatOf(ana, chat)?.reveal.sent).toEqual([]);
}, 45_000);

test("after an incomplete restore only those who were kept stay friends", async () => {
  const [ana, eva, petr] = [await newPerson(), await newPerson(), await newPerson()];
  await meet(ana, eva, { host: "Ana", guest: "Eva" });
  await meet(ana, petr, { host: "Ana", guest: "Petr" });
  await confirmPhone(ana, "601100071");
  await ana.phone.typeContacts("601100072, Olga");
  const recoveryKey = recoveryKeyOf(ana);

  /** One of two sync servers never answers. */
  const cloud = createMemoryCloud();
  for (const [name, rows] of ana.cloud.shared) cloud.shared.set(name, new Map(rows));
  const half = (): Database => ({ ...cloud.open(), syncRelays: signal([{ address: "wss://other.test", state: "synced" as const }]), useSyncRelays() {} });
  const second = createPerson(servers.config, { cloud, overrides: { openDatabase: async () => half() } });
  await eventually(() => second.session.useSession().state === "none", "no account");
  await second.session.restore(recoveryKey);
  await eventually(() => {
    const now = second.session.useSession();
    return now.state === "restoring" && now.step.type === "review contacts";
  }, "the review", 25_000);
  const rows = () => {
    const review = second.phone.useReview("");
    return review.state === "ready" ? review.rows : [];
  };
  // Blocks may be missing, so nobody is chosen for me. Friends come first, because the others are only contacts.
  expect(rows()).toMatchObject([
    { name: "Eva", leftOut: true, isFriend: true },
    { name: "Petr", leftOut: true, isFriend: true },
    { name: "Olga", leftOut: true },
  ]);
  const petrId = (() => {
    const review = second.phone.useReview("Petr");
    return review.state === "ready" ? (review.rows[0]?.id ?? "") : "";
  })();
  second.phone.finishReview([petrId]);
  second.session.finishRestore();
  expect(friendsOf(second)).toEqual(["Petr"]);

  publish(second, "Po obnovení", { to: "friends" });
  await eventually(() => titles(petr).includes("Po obnovení"), "the offer for the friend who was kept");
  expect(titles(eva)).toEqual([]);
  // Olga has my number, but I left her out.
  const olga = await newPerson();
  await bringPhone(olga, "601100072", "601100071, Ana");
  await Bun.sleep(1500);
  expect(friendsOf(second)).toEqual(["Petr"]);
}, 60_000);

test("a tap on a picture asks only the server that was named", async () => {
  const [ana, mallory] = [await newPerson(), await newPerson()];
  await meet(ana, mallory);
  const chat = await openChat(ana, mallory);
  const asked: string[] = [];
  const [named, hidden] = ["named", "hidden"].map((name) =>
    Bun.serve({ port: 0, fetch: () => (asked.push(name), new Response("", { status: 404 })) }),
  );
  const hash = "ab".repeat(32);
  const file: MediaFile = {
    key: hash,
    nonce: "ab".repeat(12),
    encryptedHash: hash,
    originalHash: hash,
    size: 5000,
    urls: [`http://127.0.0.1:${named?.port}/a`, `http://127.0.0.1:${hidden?.port}/b`],
    mimeType: "image/jpeg",
    width: 10,
    height: 10,
    blurhash: null,
  };
  await forge(mallory, servers, chat, [{ type: "file", file }]);
  const photo = await eventually(() => ana.chats.useMessages(chat).flatMap(({ content }) => (content.type === "photo" ? [content.photo] : []))[0], "the picture");
  expect(ana.photos.usePhoto(photo)).toEqual({ state: "asks first", server: `127.0.0.1:${named?.port}` });
  ana.photos.allow(photo);
  await Bun.sleep(700);
  expect(asked).toEqual(["named"]);
  await Promise.all([named?.stop(true), hidden?.stop(true)]);
});

test("the text of a deleted message is not kept", async () => {
  const [ana, ben] = [await newPerson(), await newPerson()];
  await meet(ana, ben);
  const chat = await openChat(ana, ben);
  ana.chats.sendText(chat, "Bydlím v Dlouhé 5", null);
  const sent = await eventually(() => ben.chats.useMessages(chat).find(({ content }) => content.type === "text"), "the message");
  await eventually(() => ana.chats.useMessages(chat).every(({ delivery }) => delivery !== "sending"), "the message is sent");
  ana.chats.deleteMessage(chat, sent.id);
  await eventually(() => ben.chats.useMessages(chat).some(({ content }) => content.type === "deleted"), "the deletion");
  await Bun.sleep(300);
  for (const person of [ana, ben]) {
    expect(JSON.stringify([...(person.cloud.shared.get("message")?.values() ?? [])])).not.toContain("Dlouhé");
    expect(person.chats.useMessages(chat).filter(({ content }) => content.type === "deleted")).toHaveLength(1);
  }
});

test("friends from my contacts know me by my main number", async () => {
  const [ana, ben] = [await newPerson(), await newPerson()];
  await confirmPhone(ana, "601100081");
  ana.phone.changeNumber();
  await confirmPhone(ana, "601100082");
  ana.account.setMainPhone(ana.account.useMe().phones.find(({ number }) => number.endsWith("082"))?.id ?? "");
  await bringPhone(ben, "601100083", "601100082, Ana");
  await ana.phone.typeContacts("601100083, Ben");
  ana.phone.startLookup();
  await eventually(isFriendOf(ben, "Ana"), "a friendship by the main number");
  const { friends } = await insideOf(ana, servers.config);
  expect(friends.value.map(({ own }) => own)).toEqual(["tel:+420601100082"]);
});

test("offers that are renewed together do not share their time", async () => {
  const [ana, ben] = [await newPerson(), await newPerson()];
  await meet(ana, ben);
  for (const title of ["Kolo", "Stůl"]) publish(ana, title, { to: "friends" });
  await eventually(() => titles(ben).length === 2, "the offers");
  const { shared } = ana.cloud;
  for (const [id, row] of shared.get("offer") ?? []) {
    const offer = JSON.parse(String(row.offer));
    shared.get("offer")?.set(id, { ...row, offer: JSON.stringify({ ...offer, editedAt: offer.editedAt - 20 * DAY, expiresAt: offer.expiresAt - 20 * DAY }) });
  }
  const again = createPerson(servers.config, { cloud: ana.cloud, secrets: ana.secrets });
  await eventually(() => {
    const now = again.session.useSession();
    return now.state === "restoring" && now.step.type === "found";
  }, "the account");
  again.session.finishRestore();
  const offers = [...(await insideOf(again, servers.config)).tables.offer.rows().values()].map(({ offer }) => offer);
  expect(offers.map(({ revision }) => revision)).toEqual([2, 2]);
  expect(new Set(offers.map(({ editedAt }) => editedAt)).size).toBe(2);
  for (const { editedAt, expiresAt } of offers) {
    expect(editedAt).toBeWithin(unixNow() - DAY, unixNow() + 1);
    expect(expiresAt).toBeGreaterThan(unixNow() + 26 * DAY);
  }
});

test("hellos that anybody can make take no place", async () => {
  const local = new Map();
  const ana = createPerson(servers.config, { local });
  await lookAround(ana);
  await confirmPhone(ana, "601300091");
  const to = (await insideOf(ana, servers.config)).keys.discovery("tel:+420601300091").pk;
  const message = { type: "hello", relays: servers.config.roles.inbox, attestations: [], token: null, name: null, holds: null, friendStep: null } as const;
  for (let i = 0; i < 300; i++) servers.relays[0]?.store(friendWrap(secp, message, { author: newKey(), to, now: unixNow() }));
  await Bun.sleep(2000);
  expect(local.get("_hello")?.size ?? 0).toBe(0);
  const ben = await newPerson();
  await meet(ana, ben);
  // Somebody whose number I save only later.
  const eva = await newPerson();
  await bringPhone(eva, "601300092", "601300091, Ana");
  await eventually(() => [...(local.get("_hello")?.values() ?? [])].some(({ inbox }) => inbox === "tel:+420601300091"), "the hello of a stranger");
  await ana.phone.typeContacts("601300092, Eva");
  ana.phone.startLookup();
  await eventually(() => ana.people.usePeople().friends === 2, "a friendship");
}, 30_000);

test("friends learn about how many friends I have, and somebody who has not added me does not", async () => {
  const ana = await newPerson();
  await confirmPhone(ana, "601300093");
  const friends = await Promise.all(Array.from({ length: 5 }, newPerson));
  const [ben] = friends;
  const reachOfBen = () => ben?.people.usePeople().reach;
  for (const friend of friends) {
    expect(reachOfBen()).toBe(null);
    await meet(ana, friend);
  }
  await eventually(() => friends.every(({ people }) => people.usePeople().reach === 5), "the number of friends");
  expect(ana.people.usePeople().reach).toBe(null);

  const local = new Map();
  const eva = createPerson(servers.config, { local });
  await lookAround(eva);
  await confirmPhone(eva, "601300094");
  await ana.phone.typeContacts("601300094, Eva");
  ana.phone.startLookup();
  const hello = await eventually(() => [...(local.get("_hello")?.values() ?? [])][0], "the hello of Ana");
  expect(String(hello.rumor)).toContain('"hello"');
  expect(String(hello.rumor)).not.toContain('"friends"');

  ana.people.remove(ana.people.useFriends("")[4]?.id ?? "");
  await eventually(() => friends.filter(({ people }) => people.usePeople().reach === null).length === 4, "a smaller number");
}, 30_000);

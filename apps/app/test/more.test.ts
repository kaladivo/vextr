import { afterAll, beforeAll, expect, test } from "bun:test";
import { bech32 } from "@scure/base";
import { createLocalSigner, nobleSecp, parseLink, type RelayUrl, toAppLink, toNpub } from "@vextr/core";
import { startFakeRelay } from "../../../packages/core/test/net/fake-relay";
import { readInvite } from "./support/invites";
import { meet as introduce, offersFor, publish, titles } from "./support/offers";
import { bringPhone, createPerson, eventually, lookAround, reopen, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

const newPerson = async (options: Parameters<typeof createPerson>[1] = {}) => {
  const person = createPerson(servers.config, options);
  await lookAround(person);
  return person;
};

/** Both hold the phone of the other. */
async function meet(host: Person, guest: Person) {
  host.invites.setMyName("Host");
  const link = readInvite(host);
  expect(guest.invites.read(link)).toMatchObject({ type: "friend", name: "Host", friend: null, problem: null });
  expect((await guest.invites.addFriend(link, { nickname: "Host", myName: "Guest" })).ok).toBe(true);
  await eventually(() => host.people.usePeople().friends > 0 && guest.people.usePeople().friends > 0, "a friendship by QR code");
}

test("friends by QR code see offers, pauses, edits and ends", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  await meet(host, guest);
  expect(guest.invites.read(readInvite(host))).toMatchObject({ friend: { name: "Host" }, problem: null });

  const id = publish(host, "Doučování", { to: "friends" });
  await eventually(() => titles(guest).includes("Doučování"), "the offer");
  host.offers.pause(id);
  await eventually(() => titles(guest).length === 0, "the pause");
  host.offers.resume(id);
  await eventually(() => titles(guest).length === 1, "the return");
  host.drafts.change(id, { title: "Doučování matematiky" });
  expect(host.drafts.publish(id).ok).toBe(true);
  await eventually(() => titles(guest).includes("Doučování matematiky"), "the edit");

  // A removed friend keeps what is there, but gets nothing new.
  const [friend] = host.people.useFriends("");
  host.people.remove(friend?.id ?? "");
  expect(host.people.usePeople().friends).toBe(0);
  await eventually(() => titles(guest).length === 0, "the offer moves away from a removed friend");
  publish(host, "Jen pro ostatní", { to: "friends" });
  await Bun.sleep(1500);
  expect(titles(guest)).toEqual([]);
});

test("a relay that never answers does not hold up a friendship", async () => {
  const silent = startFakeRelay({ onEvent: () => true });
  const [first = ""] = servers.config.roles.inbox;
  const config = { ...servers.config, roles: { ...servers.config.roles, inbox: [first, silent.url] } };
  const [host, guest] = [createPerson(config), createPerson(config)];
  await Promise.all([host, guest].map(lookAround));
  await meet(host, guest);
  await silent.stop();
});

test("friends in two countries find each other, however they saved the numbers", async () => {
  const region = (code: string) => ({ overrides: { region: code } });
  const [ana, ben, eva] = [await newPerson(region("US")), await newPerson(region("AR")), await newPerson(region("DE"))];
  await bringPhone(eva, "0151 23456789", "00 54 9 11 2345-6789, Ben\n+420601500001, Ana", "DE");
  await bringPhone(ben, "011 15-2345-6789", "+420 601 500 001, Ana\n+49 (0)151 23456789, Eva", "AR");
  // Her browser is American, and her number is Czech.
  await bringPhone(ana, "601500001", "+54 11 2345 6789, Ben\n0049 151 23456789, Eva\n601 500 002, Petr", "CZ");
  for (const person of [ana, ben, eva]) await eventually(() => friendsOf(person) === 2, "both friends");
  const contacts = ana.phone.useContacts("petr");
  expect(contacts.state === "ready" && contacts.rows[0]?.number).toBe("+420 601 500 002");
});

test("contacts that were refused are read once the settings of the system allow them", async () => {
  let isAllowed = false;
  const people = [{ name: "Petr", numbers: ["601 500 002"] }];
  const person = await newPerson({
    overrides: {
      contacts: {
        access: async () => (isAllowed ? "allowed" : "denied"),
        read: async () => (isAllowed ? { limited: false, people } : null),
        choose: async () => {},
      },
    },
  });
  const state = () => person.phone.useContacts("").state;
  person.phone.readContacts();
  await eventually(() => state() === "denied", "a no");
  isAllowed = true;
  person.setActive(true);
  await eventually(() => state() === "ready", "the contacts");
});

test("an offer that nobody could get goes out with the first friend", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  publish(host, "Doučování", { to: "friends" });
  const publishing = () => host.offers.useMyOffers().active[0]?.publishing.state;
  expect(publishing()).toBe("nobody yet");
  await meet(host, guest);
  await eventually(() => titles(guest).includes("Doučování"), "the offer");
  await eventually(() => publishing() === "sent", "the offer is sent");
});

/** Opens a new link of somebody who is in the list already. */
async function openAgain(guest: Person, host: Person) {
  const names = { nickname: "", myName: "" };
  expect(await guest.invites.addFriend(readInvite(host), names)).toMatchObject({ ok: true, value: { name: "Host" } });
}

const friendsOf = (person: Person) => person.people.usePeople().friends;

test("a removed friend comes back with a new code from either side, a blocked one only after unblocking", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  await meet(host, guest);
  const guestId = () => host.people.useFriends("")[0]?.id ?? "";
  const isBack = () => titles(guest).includes(publishedLast);
  let publishedLast = "";
  const publishNext = (title: string) => {
    publishedLast = title;
    publish(host, title, { to: "friends" });
  };

  // The guest does not know about the removal, and the app says that they are friends. The code works anyway.
  host.people.remove(guestId());
  await openAgain(guest, host);
  await eventually(() => friendsOf(host) === 1, "a return with my code");
  expect(host.people.useFriends("")).toMatchObject([{ name: "Guest", isWaiting: false }]);
  publishNext("Po návratu");
  await eventually(isBack, "an offer after the return");

  host.people.remove(guestId());
  const link = readInvite(guest);
  expect((await host.invites.addFriend(link, { nickname: "Guest", myName: "Host" })).ok).toBe(true);
  await eventually(() => friendsOf(host) === 1, "a return with their code");

  host.people.block(guestId());
  expect(friendsOf(host)).toBe(0);
  expect(host.people.useBlocked()).toMatchObject([{ name: "Guest" }]);
  expect(host.invites.read(readInvite(guest))).toMatchObject({ problem: "blocked" });
  host.invites.newCode();
  await openAgain(guest, host);
  await Bun.sleep(1500);
  expect(friendsOf(host)).toBe(0);

  host.people.unblock(host.people.useBlocked()[0]?.id ?? "");
  expect(host.people.useBlocked()).toEqual([]);
  await openAgain(guest, host);
  await eventually(() => friendsOf(host) === 1, "a return after unblocking");
});

test("the author sees everybody in common with a friend who asks, and not who it is", async () => {
  const [host, guest, both] = [await newPerson(), await newPerson(), await newPerson()];
  await introduce(host, guest);
  await introduce(host, both, { host: "Host", guest: "Marek" });
  await introduce(guest, both, { host: "Guest", guest: "Marek" });
  publish(host, "Sekačka", { to: "friends of friends" });
  const offer = await eventually(() => offersFor(guest).find(({ connections }) => connections.length === 2), "the offer in both ways");
  const inCommon = [{ via: "friend" }, { via: "friend of", person: { name: "Marek" } }];
  expect(offer.connections).toMatchObject(inCommon);
  expect(guest.market.request(offer.id, "Beru").ok).toBe(true);
  const request = await eventually(() => host.chats.useChats("").requests[0], "the request");
  expect(request).toMatchObject({ person: { known: null }, connections: inCommon });
});

test("a declined request can be sent again later", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  await meet(host, guest);
  publish(host, "Pračka", { to: "friends" });
  await eventually(() => titles(guest).includes("Pračka"), "the offer");
  const [row] = guest.market.useMarket().rows;
  const id = row?.id ?? "";
  expect(guest.market.request(id, "  ")).toEqual({ ok: false, reason: "empty" });
  const asked = guest.market.request(id, "Beru");
  if (!asked.ok) throw new Error(asked.reason);
  expect(guest.market.request(id, "Beru")).toEqual({ ok: false, reason: "already talking" });
  const request = await eventually(() => host.chats.useChats("").requests[0], "the request");
  expect(request.connections).toMatchObject([{ via: "friend" }]);
  host.chats.decline(request.id, "Už je pryč");
  const chat = await eventually(() => {
    const page = guest.chats.useChat(asked.value);
    return page.state === "ready" && page.chat.phase.type === "declined" && page.chat;
  }, "the answer");
  expect(chat.phase).toMatchObject({ by: "them", reason: "Už je pryč" });
  const page = guest.market.useOffer(id);
  expect(page.state === "ready" && page.offer.footer.state).toBe("cooling down");
  expect(guest.market.request(id, "Prosím")).toEqual({ ok: false, reason: "cooling down" });
});

test("members of a club see its offers until they leave", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  const created = host.clubs.create("Cyklisti");
  if (!created.ok) throw new Error(created.reason);
  const club = host.clubs.useClub(created.value);
  const link = club.state === "ready" ? club.club.link : "";
  expect(guest.invites.read(link)).toMatchObject({ type: "club", name: "Cyklisti", relays: [], problem: null });
  const invite = parseLink(link);
  if (invite?.type !== "club") throw new Error("no club");
  const further = toAppLink({ ...invite, relays: [...invite.relays, "wss://further.example/" as RelayUrl] });
  expect(guest.invites.read(further)).toMatchObject({ relays: ["further.example"] });
  expect(guest.clubs.join(link)).toEqual({ ok: true, value: created.value });
  expect(guest.clubs.join(link)).toEqual({ ok: false, reason: "already in" });
  publish(host, "Přilba", { to: null, clubs: [created.value] });
  await eventually(() => titles(guest).includes("Přilba"), "the club offer");
  expect(guest.market.useMarket().rows).toMatchObject([{ offer: { connections: [{ via: "club", name: "Cyklisti" }] } }]);
  host.clubs.leave(created.value);
  await eventually(() => host.offers.useMyOffers().paused.length === 1, "an offer for nobody is paused");
  guest.clubs.leave(created.value);
  expect(titles(guest)).toEqual([]);
});

test("nothing is lost while there is no connection", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  await meet(host, guest);
  await Promise.all(servers.relays.map((relay) => relay.stop()));
  await eventually(() => host.app.useStatus().offline, "offline", 9000);
  publish(host, "Offline nabídka", { to: "friends" });
  await eventually(() => host.offers.useMyOffers().active[0]?.publishing.state === "waiting for connection", "a waiting offer");
  expect(host.app.useStatus()).toMatchObject({ offline: true, queued: 1 });
  for (const relay of servers.relays) relay.restart();
  host.app.retryConnection();
  guest.app.retryConnection();
  await eventually(() => titles(guest).includes("Offline nabídka"), "the offer after the connection is back", 25_000);
  expect(host.app.useStatus().queued).toBe(0);
}, 45_000);

test("follows on nostr become friends when both follow each other", async () => {
  const keys = [1, 2].map(() => crypto.getRandomValues(new Uint8Array(32)));
  const [myKey, theirKey] = keys as [Uint8Array, Uint8Array];
  const [mine, theirs] = [createLocalSigner(nobleSecp, myKey), createLocalSigner(nobleSecp, theirKey)];
  for (const [author, follows, name] of [[mine, theirs, "Já"], [theirs, mine, "Ona"]] as const) {
    const common = { created_at: 1_700_000_000 };
    servers.profiles.store(await author.signEvent({ ...common, kind: 3, tags: [["p", follows.publicKey]], content: "" }));
    servers.profiles.store(await author.signEvent({ ...common, kind: 0, tags: [], content: JSON.stringify({ name }) }));
  }

  const [me, her] = [await newPerson(), await newPerson()];
  me.nostr.signInWithKey("nsec1wrong");
  expect(me.nostr.useLogin()).toMatchObject({ state: "signed out", problem: "invalid key" });
  me.nostr.signInWithKey(bech32.encodeFromBytes("nsec", myKey));
  her.nostr.signInWithKey(bech32.encodeFromBytes("nsec", theirKey));
  for (const person of [her, me]) {
    await eventually(() => person.nostr.useLogin().state === "signed in", "a login");
    const [follow] = await eventually(() => {
      const follows = person.nostr.useFollows("");
      return follows.state === "ready" && follows.rows;
    }, "the follows");
    person.nostr.choose([follow?.id ?? ""], true);
    expect((await person.nostr.addChosen()).ok).toBe(true);
  }
  await eventually(() => me.people.usePeople().friends === 1 && her.people.usePeople().friends === 1, "a friendship by npub");
  // I added her before her name was there.
  await eventually(() => me.people.useFriends("")[0]?.name === "Ona", "her name");
  expect(me.people.useFriends("")).toMatchObject([{ name: "Ona", sources: ["nostr"] }]);
  expect(me.account.useMe().nostr).toEqual({ npub: toNpub(mine.publicKey), via: "key", isReachable: true, isElsewhere: false });

  me.nostr.signOut();
  await eventually(() => me.nostr.useLogin().state === "signed out", "a logout");
  expect(me.account.useMe().nostr).toBeNull();
});

test("deleting the account ends its offers", async () => {
  const [host, guest] = [await newPerson(), await newPerson()];
  await meet(host, guest);
  publish(host, "Křeslo", { to: "friends" });
  await eventually(() => titles(guest).includes("Křeslo"), "the offer");
  expect((await host.account.deleteAccount()).ok).toBe(true);
  expect(host.session.useSession().state).toBe("none");
  expect(host.secrets.size).toBe(0);
  await eventually(() => titles(guest).length === 0, "the end");
});

test("an app that has nothing to do writes nothing", async () => {
  const idle = createPerson(servers.config);
  await lookAround(idle);
  await bringPhone(idle, "601000090", "601000091, Taxi");
  await Bun.sleep(3000);
  const before = idle.cloud.writes();
  await Bun.sleep(3000);
  expect(idle.cloud.writes()).toBe(before);
});

test("phone thumbnails stay on the device and disappear when contact access ends", async () => {
  let allowed = true;
  const person = await newPerson({
    overrides: {
      contacts: {
        access: async () => (allowed ? "allowed" : "denied"),
        read: async () => ({ limited: false, people: [{ name: "Petr", numbers: ["601 500 002"], picture: "file:///petr.jpg" }] }),
        choose: async () => {},
      },
    },
  });
  person.phone.readContacts();
  const { id } = await eventually(() => {
    const contacts = person.phone.useContacts("");
    return contacts.state === "ready" && contacts.rows[0];
  }, "Petr");
  expect(person.photos.useContactPicture(id)).toBe("file:///petr.jpg");
  expect((await reopen(person, servers.config)).photos.useContactPicture(id)).toBeNull();
  allowed = false;
  person.setActive(true);
  await eventually(() => !person.photos.useContactPicture(id), "no access");
});

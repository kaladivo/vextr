import { afterAll, beforeAll, expect, test } from "bun:test";
import { bringPhone, createPerson, eventually, lookAround, recoveryKeyOf, PICTURE, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

/** Nobody has these numbers. */
const [ANA, BEN, CLUELESS, CYRIL] = ["601000001", "601000002", "601000003", "601000004"];

let ana: Person;
let ben: Person;
let cyril: Person;

test("three people start and find each other", async () => {
  [ana, ben, cyril] = [createPerson(servers.config), createPerson(servers.config), createPerson(servers.config)];
  await Promise.all([ana, ben, cyril].map(lookAround));
  await Promise.all([
    bringPhone(ana, ANA, `${BEN}, Ben\n${CLUELESS}, Taxi`),
    bringPhone(ben, BEN, `${ANA}, Ana`),
    bringPhone(cyril, CYRIL, `${CLUELESS}, Taxi`),
  ]);
  await eventually(() => ana.people.usePeople().friends === 1 && ben.people.usePeople().friends === 1, "a friendship");
  expect(ana.people.useFriends("")).toMatchObject([{ name: "Ben", sources: ["phone"], isWaiting: false }]);
  expect(ana.people.useConnecting("")).toMatchObject([{ name: "Taxi", number: "+420 601 000 003" }]);
  expect(cyril.people.usePeople()).toMatchObject({ friends: 0, connecting: 1 });
});

test("an offer with a photo reaches friends of friends", async () => {
  await ana.drafts.addPhotos("new", [PICTURE]);
  ana.drafts.change("new", {
    type: "item",
    side: "sell",
    title: "Kolo",
    price: { mode: "amount", amount: "3 500", min: "", max: "", currency: "CZK", per: null, premium: 0 },
    inPerson: true,
    areas: [{ name: "Praha", cell: "u2fkb", distance: 10 }],
    payments: ["cash"],
    audience: { to: "friends of friends", clubs: [] },
  });
  const preview = ana.drafts.useDraft("new")?.preview;
  const published = ana.drafts.publish("new");
  if (!published.ok) throw new Error(JSON.stringify(published.problems));
  expect(ana.offers.useMyOffers().active[0]?.avatar).toBe(preview?.avatar);
  const seen = await eventually(() => cyril.market.useMarket().rows[0], "Cyril sees the offer");
  expect(seen).toMatchObject({ type: "offer", offer: { title: "Kolo", mine: false, connections: [{ via: "contact", person: { name: "Taxi" } }] } });
  const toFriend = await eventually(() => ben.market.useMarket().rows[0], "Ben sees the offer");
  expect(toFriend).toMatchObject({ type: "offer", offer: { connections: [{ via: "friend" }, { via: "my number" }] } });
  await eventually(() => ana.offers.useMyOffers().active[0]?.publishing.state === "sent", "everything is sent");
  const { photo } = seen.type === "offer" ? seen.offer : { photo: null };
  expect(await eventually(() => cyril.photos.usePhoto(photo).state === "ready", "Cyril sees the photo")).toBe(true);
});

test("a request becomes a chat, a trade and a reveal", async () => {
  const [row] = cyril.market.useMarket().rows;
  const asked = cyril.market.request(row?.id ?? "", "Ahoj, je kolo ještě volné?");
  if (!asked.ok) throw new Error(asked.reason);
  const request = await eventually(() => ana.chats.useChats("").requests[0], "Ana gets the request");
  expect(request).toMatchObject({ unread: 1, note: "new request", connections: [{ via: "contact", person: { name: "Taxi" } }] });
  ana.chats.accept(request.id);
  const chatOf = (person: Person) => {
    const page = person.chats.useChat(request.id);
    return page.state === "ready" ? page.chat : null;
  };
  await eventually(() => chatOf(cyril)?.phase.type === "open", "an open chat");

  cyril.chats.sendText(request.id, "Kdy se potkáme?", null);
  await ana.chats.sendPhoto(request.id, PICTURE);
  await eventually(() => cyril.chats.useMessages(request.id).some(({ content }) => content.type === "photo"), "a photo in the chat");
  await eventually(() => ana.chats.useMessages(request.id).length === 4, "all messages");
  expect(ana.chats.useMessages(request.id).map(({ content }) => content.type).toSorted()).toEqual(["event", "photo", "request", "text"]);
  await eventually(() => ana.chats.useMessages(request.id).every(({ delivery }) => delivery === null || delivery === "sent"), "everything is sent");

  const terms = { price: { amount: "3 400", currency: "CZK" }, sats: null, rate: null, place: "Nádraží", time: 2_000_000_000, payments: ["cash" as const] };
  expect(cyril.chats.propose(request.id, terms).ok).toBe(true);
  const trade = await eventually(() => {
    const found = chatOf(ana)?.trade;
    return found?.state === "proposed" && found;
  }, "a proposal");
  expect(chatOf(ana)?.next).toBe("answer trade");
  expect(ana.chats.agree(request.id, trade.id).ok).toBe(true);
  await eventually(() => chatOf(cyril)?.trade.state === "agreed", "an agreement");

  for (const [person, name] of [[ana, "Ana"], [cyril, "Cyril"]] as const) expect(person.account.setName(name).ok).toBe(true);
  expect(ana.reveal.ask(request.id, ["name", "phone"]).ok).toBe(true);
  const question = await eventually(() => {
    const found = chatOf(cyril)?.reveal.question;
    return found?.state === "they asked" && found;
  }, "a question");
  expect(question.fields).toEqual(["name", "phone"]);
  expect((await cyril.reveal.accept(request.id, question.id)).ok).toBe(true);
  const [seenByAna, seenByCyril] = [
    await eventually(() => chatOf(ana)?.reveal.theirs?.phone?.verified && chatOf(ana), "Ana knows Cyril"),
    await eventually(() => chatOf(cyril)?.reveal.theirs?.phone?.verified && chatOf(cyril), "Cyril knows Ana"),
  ];
  expect(seenByAna.reveal.theirs).toMatchObject({ name: "Cyril", phone: { number: "+420 601 000 004", verified: true } });
  expect(seenByCyril.person.known?.name).toBe("Ana");

  expect(ana.reveal.addAsFriend(request.id, "Cyril").ok).toBe(true);
  expect(cyril.reveal.addAsFriend(request.id, "Ana").ok).toBe(true);
  await eventually(() => ana.people.usePeople().friends === 2 && cyril.people.usePeople().friends === 1, "a new friendship", 20_000);
});

test("a second device gets everything from the recovery key", async () => {
  const recoveryKey = recoveryKeyOf(ana);
  expect(await ana.account.exportDiagnostics()).toEqual({ ok: true, value: expect.not.stringContaining(recoveryKey) });
  expect(ana.account.useBackedUp()).toBe(false);
  ana.account.markBackedUp();
  expect(ana.account.useBackedUp()).toBe(true);
  const second = createPerson(servers.config, { cloud: ana.cloud });
  await eventually(() => second.session.useSession().state === "none", "no account");
  expect(await second.session.restore(recoveryKey.slice(0, -1))).toEqual({ ok: false, reason: "invalid" });
  expect((await second.session.restore(` ${recoveryKey.toUpperCase()}\n`)).ok).toBe(true);
  await eventually(() => {
    const session = second.session.useSession();
    return session.state === "restoring" && session.step.type === "found" && session.step;
  }, "the account");
  second.session.finishRestore();
  // Whoever entered the recovery key has it.
  expect(second.account.useBackedUp()).toBe(true);
  expect(second.people.usePeople().friends).toBe(2);
  expect(second.chats.useChats("").chats).toHaveLength(1);
  expect(second.offers.useMyOffers().active).toMatchObject([{ title: "Kolo", publishing: { state: "sent" } }]);
});

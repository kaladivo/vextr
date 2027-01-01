import { afterEach, expect, test } from "bun:test";
import {
  checkReveal,
  closestFirst,
  createLocalSigner,
  DAY,
  discoveryKey,
  newOffer,
  nobleSecp,
  parseEvent,
  proveReveal,
  reviseOffer,
  routeText,
  unixNow,
  type ChatPair,
  type Hex,
  type Offer,
  type RevealValues,
  type TelIdentifier,
} from "../src/index";
import { freshConversationKey, nip44Decrypt } from "../src/nip44";
import { randomKeyPair } from "../src/secp";
import { createDirectory } from "./directory";
import { bike, required, sats } from "./fixtures";
import { startFakeRelay, until as untilWithin, type FakeRelay } from "./net/fake-relay";
import { createStorage, goOnline, type Person, type SeenOffer, type Storage } from "./person";

const directories = [createDirectory("one.example"), createDirectory("two.example")];
const [first] = directories.map(required);
const eva = "tel:+420777000001";
const plumber = "tel:+420777000002";
const nameOf = (id: string) => (id === eva ? "Eva" : "?");
const numberOf = (seed: number): TelIdentifier => `tel:+42060000000${seed}`;
const until = (condition: () => boolean) => untilWithin(condition, 15_000);

const online = new Set<Person>();
const relays: FakeRelay[] = [];

function start(options: Parameters<typeof startFakeRelay>[0] = {}): FakeRelay {
  const relay = startFakeRelay(options);
  relays.push(relay);
  return relay;
}

afterEach(async () => {
  for (const person of online) person.goOffline();
  await Promise.all(relays.map((relay) => relay.stop()));
});

/** The roles of the spec: one relay that gates inboxes, one open relay for both, two for the market. */
const inbox = start({ gated: true });
const both = start();
const market = start();
const third = start();
const world = {
  directories,
  roles: { inbox: [inbox.url, both.url], market: [market.url, both.url, third.url] },
};

function appear(store: Storage): Person {
  const person = goOnline(store, world);
  online.add(person);
  return person;
}

function leave(person: Person) {
  person.goOffline();
  online.delete(person);
}

function draft(from: Offer, change: Partial<Offer> = {}): Offer {
  const now = unixNow();
  const { id, publishedAt, expiresAt } = newOffer(from, now);
  return { ...from, ...change, id, publishedAt, expiresAt, relays: [market.url, both.url] } as Offer;
}

const find = (person: Person, id: Hex) => person.browse().find(({ version }) => version.offer.id === id);
const sees = (person: Person, { id, title }: Offer) => find(person, id)?.version.offer.title === title;
const routes = ({ received }: SeenOffer) =>
  closestFirst(received.readers.map(({ route }) => route)).map((route) => routeText(route, nameOf));

async function reveal(person: Person, { offer, request }: ChatPair, ask: Hex, name: string) {
  const { root, number } = person.store;
  const { me } = person.chat({ offer, request });
  const to = me.pk === offer ? request : offer;
  const [npub, phone] = [randomKeyPair(nobleSecp), discoveryKey(nobleSecp, root, number)];
  const values: RevealValues = { name, photo: null, phone: number, npub: `nostr:${npub.pk}` };
  const signers = [npub, phone].map(({ sk }) => createLocalSigner(nobleSecp, sk));
  const proofs = await Promise.all(signers.map((signer) => proveReveal(signer, { from: me.pk, to, ask, values })));
  const attestation = required(first).attest(phone.pk, number, unixNow()).event;
  await person.chat({ offer, request }).say({ type: "reveal-ok", re: ask, reveal: { values, proofs, attestation } });
}

test("Ana, Ben, Cyril and Dana", async () => {
  const [ana, cyril, dana] = [
    appear(createStorage(1, numberOf(1), [eva])),
    appear(createStorage(3, numberOf(3), [plumber])),
    appear(createStorage(4, numberOf(4), [])),
  ];
  let ben = appear(createStorage(2, numberOf(2), [eva, plumber]));

  // Ana posts to friends of friends. Ben and Ana saved the number of Eva, who does not use Vextr.
  const deal = draft(sats);
  await ana.saveOffer(deal, { to: "friends of friends", clubs: [] });
  await until(() => sees(ben, deal));
  const seen = required(find(ben, deal.id));
  expect(seen.version.offer).toEqual(deal);
  expect(routes(seen)).toEqual(["You both have Eva's number"]);

  // Ben asks. Ana learns how they are connected and nothing else.
  const pair = await ben.ask(seen, "Mám zájem");
  await until(() => ana.requestsFor(deal.id).length === 1);
  const [asked] = ana.requestsFor(deal.id);
  expect(asked?.pair).toEqual(pair);
  expect(asked?.routes.map((route) => routeText(route, nameOf))).toEqual(["You both have Eva's number"]);
  await ana.chat(pair).say({ type: "accept", re: required(ana.chat(pair).request).id });
  await until(() => ben.chat(pair).phase === "accepted");

  // One relay goes down in the middle of the deal, later the other one. Nobody notices.
  await market.stop();
  const request = required(ben.chat(pair).request).id;
  const terms = {
    sats: 100_000,
    price: { amount: "2500", currency: "CZK" },
    rate: null,
    place: "Náměstí Svobody",
    time: unixNow() + DAY,
    payments: ["lightning"],
  } as const;
  const proposal = await ben
    .chat(pair)
    .say({ type: "trade", re: request, n: ben.chat(pair).nextTrade, trade: terms });
  await until(() => ana.chat(pair).trade?.id === proposal);
  await ana.chat(pair).say({ type: "trade-ok", re: proposal });
  await until(() => ben.chat(pair).trade?.agreed === true);
  const cheaper = reviseOffer(deal, { title: "Koupím bitcoin, spěchá" }, unixNow());
  void ana.saveOffer(cheaper, { to: "friends of friends", clubs: [] });
  await until(() => sees(ben, cheaper));
  expect(ana.pending()).toBeGreaterThan(0);

  market.restart();
  await until(() => ana.pending() === 0);
  await both.stop();
  const better = await ana
    .chat(pair)
    .say({ type: "trade", re: request, n: ana.chat(pair).nextTrade, trade: { ...terms, sats: 99_000 } });
  await until(() => ben.chat(pair).trade?.id === better);
  expect(ben.chat(pair).trade).toMatchObject({ by: "them", agreed: false });
  await ben.chat(pair).say({ type: "trade-ok", re: better });
  await until(() => ana.chat(pair).trade?.agreed === true);
  expect(ana.chat(pair).trade).toMatchObject({ trade: { sats: 99_000 } });
  both.restart();

  // They reveal themselves. Ben answers with proofs, then Ana's app answers with her values.
  await ana.chat(pair).say({ type: "reveal-ask", re: request, fields: ["name", "phone", "npub"] });
  await until(() => ben.chat(pair).reveal.open !== null);
  const ask = required(ben.chat(pair).reveal.open);
  expect(ask).toMatchObject({ by: "them", fields: ["name", "phone", "npub"] });
  await reveal(ben, pair, ask.id, "Ben");
  expect(ben.chat(pair).reveal.received).toEqual([]);
  await until(() => ana.chat(pair).reveal.due !== null);
  await reveal(ana, pair, required(ana.chat(pair).reveal.due).id, "Ana");
  await until(() => ben.chat(pair).reveal.received.length === 1);
  for (const [me, other] of [
    [ana, ben],
    [ben, ana],
  ] as const) {
    const { me: own, reveal: state } = me.chat(pair);
    const answer = required(state.received[0]);
    const result = checkReveal(nobleSecp, own, other.chat(pair).me.pk, answer, [required(first).attester], unixNow());
    expect(result.npub).toBe(true);
    expect(result.phone?.hash).toBe(required(first).hashOf(other.store.number));
    expect(state).toMatchObject({ due: null, waiting: null, sent: ["name", "phone", "npub"] });
  }

  // Dana scans Ana's QR code. Ben and Ana save each other's number and find each other through the directory.
  await dana.scanQr(ana.showQr("Ana"), "Dana");
  await until(() => ana.friends().length === 1 && dana.friends().length === 1);
  await Promise.all([ana.verifyNumber(), ben.verifyNumber()]);
  await ana.saveContact(ben.store.number);
  await ben.saveContact(ana.store.number);
  expect(await ben.findContacts()).toBe(1);
  await until(() => ana.friends().length === 2 && ben.friends().length === 1);
  await until(() => routes(required(find(ben, deal.id))).length === 3);
  expect(routes(required(find(ben, deal.id)))).toEqual([
    "Your friend",
    "Has your number",
    "You both have Eva's number",
  ]);

  // An offer for friends only.
  const old = draft(bike);
  await ana.saveOffer(old, { to: "friends", clubs: [] });
  for (const friend of [dana, ben]) {
    await until(() => sees(friend, old));
    expect(routes(required(find(friend, old.id)))).toEqual(["Your friend"]);
  }
  const bensRequest = await dana.ask(required(find(dana, old.id)), "Ještě je?");
  await until(() => ana.requestsFor(old.id).length === 1);
  expect(required(ana.requestsFor(old.id)[0])).toEqual({ pair: bensRequest, routes: [{ via: "own" }] });

  // Ben loses his connection. Ana edits both offers, removes Dana, and posts another one.
  const { store } = ben;
  leave(ben);
  const [danaKey] = dana.discoveryPubkeys;
  const edited = reviseOffer(old, { title: "Kolo se slevou" }, unixNow());
  const dealer = reviseOffer(cheaper, { title: "Koupím bitcoin levně" }, unixNow());
  await ana.removeFriend(required(danaKey));
  await ana.saveOffer(edited, { to: "friends", clubs: [] });
  await ana.saveOffer(dealer, { to: "friends of friends", clubs: [] });
  const later = draft(bike, { title: "Brusle" });
  await ana.saveOffer(later, { to: "friends", clubs: [] });
  await until(() => ana.pending() === 0);

  // Dana loses the offer and never sees the new title, although she still has the old keys.
  await until(() => find(dana, old.id) === undefined);
  const danaReads = () => JSON.stringify([...dana.store.rumors.values()].map((rumors) => [...rumors.values()]));
  expect(danaReads()).toContain("Kolo Author");
  expect(danaReads()).not.toContain("Kolo se slevou");
  expect(danaReads()).not.toContain("Brusle");

  // Ben comes back with what his phone had stored and catches up.
  const [, anaPhone] = ana.discoveryPubkeys;
  const circleOfAna = () => required(store.friends.get(required(anaPhone))?.grant).epoch.id;
  const circleBefore = circleOfAna();
  ben = appear(store);
  await until(() => [edited, dealer, later].every((offer) => sees(ben, offer)));
  expect(ben.browse().length).toBe(3);
  expect(circleOfAna()).not.toBe(circleBefore);
  expect(ben.chat(pair).trade?.agreed).toBe(true);

  // He reaches Ana in her new mailbox.
  const skis = draft(bike, { title: "Lyže" });
  await ben.saveOffer(skis, { to: "friends", clubs: [] });
  await until(() => sees(ana, skis));
  expect(find(dana, skis.id)).toBeUndefined();

  // Ana ends an offer.
  await ana.saveOffer(reviseOffer(later, { status: "ended" }, unixNow()), { to: "friends", clubs: [] });
  await until(() => find(ben, later.id) === undefined);

  // Cyril has no path to anyone. Even with every relay in hand, none of his keys opens anything.
  const events = [...new Map(relays.flatMap(({ stored }) => [...stored])).values()];
  const wraps = events.filter(({ kind }) => kind === 1059);
  expect(cyril.browse()).toEqual([]);
  expect(cyril.store.rumors.size).toBe(0);
  for (const { sk } of cyril.keys()) {
    for (const { content, pubkey } of wraps) {
      expect(() => nip44Decrypt(content, freshConversationKey(nobleSecp, sk, pubkey))).toThrow("payload mac");
    }
  }

  // Relays saw wraps and disposable keys, never a number, a name or a lasting author.
  const everything = JSON.stringify(relays.map(({ log }) => log));
  for (const secret of ["777000001", "60000000", "Kolo Author", "Mám zájem", "Náměstí Svobody", "levně"]) {
    expect(everything).not.toContain(secret);
  }
  expect(new Set(wraps.map(({ pubkey }) => pubkey)).size).toBe(wraps.length);
  // A connection that reads an inbox carries nothing else but the discovery event of that same key, so a relay cannot
  // tie the key to what its owner sends. And no other connection carries an event of such a key.
  const inboxKeys = [ana, ben, cyril, dana].flatMap(({ discoveryPubkeys }) => discoveryPubkeys);
  for (const { log } of relays) {
    const sockets = Map.groupBy(log, ({ socket }) => socket);
    for (const messages of sockets.values()) {
      const text = messages.map(({ message }) => JSON.stringify(message));
      const read = inboxKeys.filter((key) => text.some((message) => message.startsWith('["REQ"') && message.includes(key)));
      const signers = messages.flatMap(({ message: [verb, sent] }) => (verb === "EVENT" ? [required(parseEvent(sent)).pubkey] : []));
      const isInbox = read.length > 0 || signers.some((signer) => inboxKeys.includes(signer));
      if (isInbox) expect(new Set([...read, ...signers]).size).toBe(1);
    }
  }
  expect([ana, ben, cyril, dana].flatMap(({ errors }) => errors)).toEqual([]);
}, 60_000);

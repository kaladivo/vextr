import { expect, test } from "bun:test";
import { replacedTemplate } from "../src/body";
import { macOf } from "../src/circle";
import {
  bodyKey,
  checkRequest,
  circleFromSecret,
  closestFirst,
  crowdedCircles,
  DAY,
  doneKey,
  epochKeys,
  geohashCell,
  isRenewalDue,
  isValidOffer,
  jobWrap,
  mergeArrivals,
  needsNewGeneration,
  newOffer,
  nobleSecp,
  offerKey,
  openWrap,
  parseBody,
  parsePointer,
  planPosting,
  proveRequest,
  readersFor,
  reviseOffer,
  startEpoch,
  storeBody,
  targetsFor,
  visibleOffer,
  type Arrival,
  type Job,
  type Network,
  type Offer,
  type OwnOffer,
  type Reader,
  type RequestProof,
  type Rumor,
  type StoredOffer,
  type Target,
} from "../src/index";
import { toRumor } from "../src/event";
import { offerTemplate, parseOffer } from "../src/offer";
import { pointerTemplate } from "../src/pointer";
import { bike, key, NOW, photo, RELAYS, required, sats } from "./fixtures";

const root = new Uint8Array(16).fill(5);
const author = offerKey(nobleSecp, root, bike.id);
const generation = startEpoch([], RELAYS, NOW);
const body = bodyKey(nobleSecp, root, bike.id, generation.id);
const contact = circleFromSecret(nobleSecp, key(30).sk);
const eva = "tel:+420777123456" as const;
const reader: Reader = { type: "contact", circle: contact, relays: RELAYS, route: { via: "contact", identifier: eva } };
const target: Target = { type: "contact", pubkey: contact.key.pk, owner: contact.key.pk, macKey: contact.macKey, relays: RELAYS };
const version = (offer: Offer, at = NOW, by = author) => required(parseOffer(toRumor(offerTemplate({ ...offer, editedAt: at }), by.pk)));
const inBody = { key: body, relays: RELAYS, expiresAt: NOW + 35 * DAY };
const received = { offerPubkey: author.pk, bodies: [inBody], readers: [reader] };
const store = (events: readonly (Offer | ReturnType<typeof version> | "replaced")[], from = body.pk) =>
  required(
    events.reduce<StoredOffer | null>((stored, event) => {
      if (event === "replaced") return storeBody(stored, { body: from, version: null });
      return storeBody(stored, { body: from, version: "offer" in event ? event : version(event) });
    }, null),
  );

test("bodies round trip", () => {
  const haircut: Offer = {
    ...bike,
    type: "service",
    side: "sell",
    price: { type: "amount", amount: "300.50", currency: "EUR", per: "hour" },
  };
  const wanted: Offer = { ...bike, side: "buy", price: { type: "ask" }, status: "ended" };
  const range: Offer = { ...bike, price: { type: "range", min: "0", max: "500", currency: "CZK", per: null } };
  const gift: Offer = { ...bike, price: { type: "free" }, payments: [], remote: true, status: "paused" };
  for (const offer of [bike, sats, haircut, wanted, range, gift]) expect(version(offer).offer).toEqual(offer);
  expect(offerTemplate(bike).tags).toContainEqual(["price", "4500", "CZK"]);
});

test("tags are what NIP-69 and NIP-99 describe", () => {
  const tagsOf = (offer: Offer, ...names: string[]) => offerTemplate(offer).tags.filter(([name = ""]) => names.includes(name));
  const paid: Offer = { ...sats, terms: { ...sats.terms, networks: ["onchain", "lightning"] } };
  expect(tagsOf(paid, "pm", "layer")).toEqual([["pm", "cash"], ["layer", "onchain", "lightning"]]);
  expect(version(paid).offer).toEqual(paid);
  expect(tagsOf(bike, "pm")).toEqual([["pm", "cash", "lightning"]]);
  expect(tagsOf({ ...bike, price: { type: "free" }, payments: [] }, "pm", "price")).toEqual([["price", "0", "EUR"]]);
  expect(tagsOf({ ...bike, text: `${"ř".repeat(120)}\nsecond line` }, "summary")).toEqual([["summary", "ř".repeat(100)]]);
  expect(tagsOf({ ...bike, text: "" }, "summary")).toEqual([]);
});

test("bad bodies are rejected", () => {
  const { tags, content, kind } = offerTemplate(sats);
  const parse = (name: string, ...values: string[]) => {
    const changed = [...tags.filter(([other]) => other !== name), ...(values.length > 0 ? [[name, ...values]] : [])];
    return parseOffer(toRumor({ kind, content, tags: changed, created_at: NOW }, author.pk));
  };
  expect(parse("nothing")).not.toBeNull();
  for (const name of ["d", "t", "k", "title", "status", "revision", "expiration", "relay", "f", "fa"])
    expect(parse(name)).toBeNull();
  expect(parse("fa", "5000", "1000")).toBeNull();
  expect(parse("fa", "1e9")).toBeNull();
  expect(parse("premium", "lots")).toBeNull();
  expect(parse("title", "x".repeat(101))).toBeNull();
  expect(parse("revision", "0")).toBeNull();
  expect(parse("relay", "http://evil.example")).toBeNull();
  expect(parse("fa", "2000")?.offer).toMatchObject({ terms: { min: "2000", max: "2000" } });
  expect(parse("pm", "cash", "bank", "revolut")?.offer.payments).toEqual(["cash", "other"]);
  const [area] = bike.areas.map(required);
  const isRead = (change: Partial<Offer>) =>
    parseOffer(toRumor(offerTemplate({ ...bike, ...change } as Offer), author.pk)) !== null;
  expect(isRead({ areas: [{ ...required(area), cell: "u2ed4xyz" }] })).toBe(false);
  expect(isRead({ areas: [{ ...required(area), distance: 0 }] })).toBe(false);
  expect(isRead({ price: { type: "range", min: "500", max: "300", currency: "CZK", per: null } })).toBe(false);
  const { tags: bikeTags } = offerTemplate(bike);
  const lostCell = { ...offerTemplate(bike), tags: bikeTags.filter(([name]) => name !== "g") };
  expect(parseOffer(toRumor(lostCell, author.pk))).toBeNull();
});

test("a new offer is valid, and the app learns before sending when it is not", () => {
  const { id: _, status: __, publishedAt: ___, expiresAt: ____, revision: _____, editedAt: ______, ...draft } = bike;
  const offer = newOffer(draft, NOW);
  expect(version(offer).offer).toEqual(offer);
  expect(isValidOffer(offer)).toBe(true);
  expect(isValidOffer({ ...offer, title: "x".repeat(101) })).toBe(false);
  // Every part is within its limit, the whole is too large.
  const photos = Array.from({ length: 5 }, () => photo);
  expect(isValidOffer({ ...offer, images: photos })).toBe(true);
  expect(isValidOffer({ ...offer, images: photos, text: "€".repeat(5000) })).toBe(false);
  expect(isValidOffer({ ...offer, images: [...photos, photo] })).toBe(false);
  const area = { name: "Brno", cell: geohashCell(49.19, 16.6), distance: 10 };
  expect(isValidOffer({ ...offer, areas: [area, area, area] })).toBe(true);
  expect(isValidOffer({ ...offer, areas: [area, area, area, area] })).toBe(false);
});

test("the highest revision wins, then time, then id, in any order", () => {
  const second = reviseOffer(bike, { title: "Kolo, sleva" }, NOW + 5);
  const versions = [
    version(bike, NOW + 99),
    version(second, NOW + 5),
    version({ ...second, title: "Z druhého telefonu" }, NOW + 6),
  ];
  for (const list of [versions, versions.toReversed(), [...versions, ...versions]]) {
    expect(store(list).version).toEqual(required(versions[2]));
  }
  const twins = [version({ ...second, title: "A" }), version({ ...second, title: "B" })];
  expect(store(twins)).toEqual(store(twins.toReversed()));
});

test("an ended offer stays ended when an old version comes back", () => {
  const renewed = reviseOffer(bike, {}, NOW + 10 * DAY);
  const ended = reviseOffer(renewed, { status: "ended" }, NOW + 11 * DAY);
  expect(ended.expiresAt).toBe(renewed.expiresAt);
  const stored = store([ended, renewed, bike]);
  expect(visibleOffer(stored, received, NOW)).toBeNull();
  expect(stored.forgetAt).toBe(NOW + 38 * DAY);
  // Another phone of the author, which did not know of the end, renewed it twice.
  const late = reviseOffer(reviseOffer(renewed, {}, NOW + 12 * DAY), {}, NOW + 13 * DAY);
  expect(late.revision).toBeGreaterThan(ended.revision);
  for (const list of [[late, ended], [ended, late]]) expect(store(list.map((offer) => version(offer, offer.editedAt))).version?.offer).toEqual(ended);
  expect([isRenewalDue(bike, NOW), isRenewalDue(bike, NOW + 13 * DAY), isRenewalDue(bike, NOW + 15 * DAY), isRenewalDue(ended, NOW + 37 * DAY)]).toEqual([
    false,
    false,
    true,
    false,
  ]);
});

test("a paused offer hides until it is active again", () => {
  const paused = reviseOffer(bike, { status: "paused" }, NOW + DAY);
  expect(paused.expiresAt).toBe(bike.expiresAt);
  expect(visibleOffer(store([paused, bike]), received, NOW + DAY)).toBeNull();
  expect(isRenewalDue(paused, NOW + 27 * DAY)).toBe(false);
  // An edit does not wake it up, and it can rest for longer than readers keep it.
  const edited = reviseOffer(paused, { title: "Kolo" }, NOW + 40 * DAY);
  expect(edited).toMatchObject({ status: "paused", expiresAt: bike.expiresAt });
  const resumed = reviseOffer(edited, { status: "active" }, NOW + 41 * DAY);
  const later = { ...received, bodies: [{ ...inBody, expiresAt: NOW + 70 * DAY }] };
  const versions = [paused, resumed, bike].map((offer) => version(offer, offer.editedAt));
  expect(visibleOffer(store(versions), later, NOW + 41 * DAY)?.offer).toEqual(resumed);

  // Readers who have it learn about the pause. Nobody new gets it.
  const done = new Map<string, number>();
  expect(planPosting([{ ...own, offer: paused }], network, done, NOW + DAY).map(({ type }) => type)).toEqual(["body"]);
  expect(planPosting([{ ...own, offer: resumed }], network, done, NOW + 41 * DAY).map(({ type }) => type)).toEqual([
    "body",
    "pointer",
    "pointer",
    "pointer",
  ]);
});

test("a replaced body ends the offer for those who have no newer one", () => {
  const stored = store([bike, "replaced", reviseOffer(bike, {}, NOW)]);
  expect(stored).toEqual(store(["replaced", reviseOffer(bike, {}, NOW), bike]));
  expect(visibleOffer(stored, received, NOW)).toBeNull();
  const moved = { ...received, bodies: [{ ...inBody, key: key(70) }, inBody] };
  expect(visibleOffer(stored, moved, NOW)?.offer.revision).toBe(2);
});

const point = (to = target, by = author, at = NOW) =>
  toRumor(pointerTemplate(by.pk, body, RELAYS, to, at), by.pk);
const arrive = (rumor: Rumor, now = NOW) => parsePointer(nobleSecp, rumor, reader, now);

test("a pointer leads to the body", () => {
  const arrival = required(arrive(point()));
  expect(arrival).toMatchObject({ offerPubkey: author.pk, body: inBody, sentAt: NOW });
  const write = (offer: Offer, by = author) => toRumor(offerTemplate(offer), by.pk);
  const read = (rumor: Rumor) => parseBody(rumor, arrival.offerPubkey, body.pk, NOW);
  expect(read(write(bike))?.version?.offer).toEqual(bike);
  expect(read(toRumor(replacedTemplate(NOW), author.pk))).toEqual({ body: body.pk, version: null });
  expect(replacedTemplate(NOW)).toMatchObject({ tags: [["status", "replaced"]], content: "" });
  // Another reader also holds the body key.
  expect(read(write(bike, key(9)))).toBeNull();
  expect(read(toRumor(replacedTemplate(NOW), key(9).pk))).toBeNull();
  expect(read(write({ ...bike, expiresAt: NOW + 900 * DAY }))).toBeNull();
});

test("a pointer without the right MAC or time is dropped", () => {
  const outsider = { ...target, macKey: new Uint8Array(32) };
  expect(arrive(point(outsider))).toBeNull();
  expect(arrive(point({ ...target, type: "club" }))).toBeNull();
  expect(arrive(point({ ...target, pubkey: key(31).pk }))).toBeNull();
  // Somebody copies the tags of a real pointer under another offer key.
  expect(arrive(toRumor(point(), key(9).pk))).toBeNull();
  expect(arrive(toRumor({ ...point(), tags: [] }, author.pk))).toBeNull();
  expect(arrive(point(), NOW + 35 * DAY)).toBeNull();
  // A date in the future would keep a circle crowded for as long as its author likes.
  expect(arrive(point(target, author, NOW + DAY))).toBeNull();
});

const friendCircle = circleFromSecret(nobleSecp, key(42).sk);
const evaCircle = circleFromSecret(nobleSecp, key(47).sk);
const club = circleFromSecret(nobleSecp, key(43).sk);
const network: Network = {
  own: [{ ...epochKeys(nobleSecp, root, "ab".repeat(16)), relays: ["wss://mine.example"] }],
  ownNumbers: [circleFromSecret(nobleSecp, key(44).sk)],
  contacts: [
    { identifier: eva, circle: contact, excluded: false },
    { identifier: "tel:+420777999999", circle: circleFromSecret(nobleSecp, key(45).sk), excluded: true },
  ],
  friends: [
    { peer: key(50).pk, identifier: null, circle: friendCircle, mailbox: key(46).pk, relays: RELAYS },
    { peer: key(51).pk, identifier: eva, circle: evaCircle, mailbox: key(48).pk, relays: RELAYS },
  ],
  clubs: [{ circle: club, relays: RELAYS }],
  marketRelays: [...RELAYS, "wss://three.example"],
};

test("each audience reaches the right keys", () => {
  const reach = (audience: Parameters<typeof targetsFor>[0]) =>
    targetsFor(audience, network).map(({ type, pubkey }) => [type, pubkey]);
  expect(reach({ to: "friends", clubs: [] })).toEqual([
    ["mailbox", key(46).pk],
    ["mailbox", key(48).pk],
  ]);
  expect(reach({ to: "friends of friends", clubs: [] })).toEqual([
    ["contact", contact.key.pk],
    ["friend", friendCircle.key.pk],
    ["friend", evaCircle.key.pk],
  ]);
  expect(reach({ to: null, clubs: [club.key.pk] })).toEqual([["club", club.key.pk]]);
  expect(reach({ to: null, clubs: [key(9).pk] })).toEqual([]);
  expect(reach({ to: "friends", clubs: [club.key.pk] }).map(([type]) => type)).toEqual(["mailbox", "mailbox", "club"]);
  const excludesEva = { ...network, contacts: network.contacts.map((entry) => ({ ...entry, excluded: true })) };
  expect(targetsFor({ to: "friends", clubs: [] }, excludesEva).map(({ pubkey }) => pubkey)).toEqual([key(46).pk]);
  expect(targetsFor({ to: "friends of friends", clubs: [] }, excludesEva).map(({ type }) => type)).toEqual(["friend"]);
});

test("posts go to two recommended relays and are read from all of them", () => {
  expect(targetsFor({ to: "friends of friends", clubs: [] }, network)[0]?.relays).toEqual(RELAYS);
  const readers = readersFor(network);
  expect(readers.length).toBe(8);
  expect(readers.filter(({ type }) => type === "contact").map(({ relays }) => relays.length)).toEqual([3, 3, 3]);
  expect(readers[0]?.relays).toEqual(["wss://mine.example"]);
});

test("routes merge, closest first, and never tell circle from mailbox", () => {
  const readers = readersFor(network);
  const arrivals = readers.map((item): Arrival => ({
    offerPubkey: author.pk,
    body: inBody,
    sentAt: NOW,
    reader: item,
  }));
  const merged = mergeArrivals([...arrivals, ...arrivals]);
  expect(merged.get(author.pk)?.readers.length).toBe(8);
  expect(merged.get(author.pk)?.bodies).toEqual([inBody]);
  const routes = closestFirst(readers.toReversed().map(({ route }) => route));
  expect(routes.slice(0, 3)).toEqual([{ via: "own" }, { via: "own" }, { via: "own number" }]);
  expect(closestFirst(readers.map(({ route }) => route))).toEqual(routes);
  const moved = { ...required(arrivals[0]), body: { ...inBody, key: key(70) }, sentAt: NOW + 1 };
  expect(mergeArrivals([...arrivals, moved]).get(author.pk)?.bodies.map(({ key: { pk } }) => pk)).toEqual([
    key(70).pk,
    body.pk,
  ]);
});

test("a request proves everything in common and never names me", () => {
  const me = key(60);
  const [ownCircle, ownMailbox, ownNumber, evaNumber, , friend, , inClub] = readersFor(network).map(required);
  const [mine] = network.own.map(({ circle }) => circle);
  const friendOfAuthor = [{ peer: key(70).pk, identifier: null, circle: required(mine), mailbox: key(71).pk, relays: RELAYS }];
  const prove = (readers: readonly (Reader | undefined)[], friends: Network["friends"] = friendOfAuthor) =>
    required(proveRequest({ ...received, readers: readers.map(required) }, me, friends));
  const own: OwnOffer = { offer: bike, audience: { to: "friends of friends", clubs: [] }, generations: [generation] };
  const check = (proof: RequestProof, from = me.pk, about = own, byWhom = network) =>
    checkRequest(nobleSecp, root, proof, from, about, byWhom);
  const unproven = [{ via: "unproven" } as const];

  const inCommon = [
    { via: "friend", peer: key(50).pk },
    { via: "contact", identifier: eva },
    { via: "club", club: club.key.pk },
  ] as const;
  const proof = prove([ownNumber, evaNumber, inClub, friend]);
  expect(proof).toMatchObject({ circles: { length: 3 }, friends: [] });
  expect(check(proof)).toEqual(inCommon);
  // My own number only when there is nothing else.
  const secondNumber = { ...required(ownNumber), circle: circleFromSecret(nobleSecp, key(49).sk) };
  expect(prove([ownNumber, secondNumber]).circles).toMatchObject([{ pubkey: ownNumber?.circle.key.pk }]);
  // Not a reader of this offer.
  expect(check(proof, key(61).pk)).toBeNull();
  expect(check({ ...proof, mac: "0".repeat(64) })).toBeNull();
  // A reader, but the circle does not hold.
  const circle = required(prove([evaNumber]).circles[0]);
  const claim = (changes: Partial<typeof circle>) => check({ ...proof, circles: [{ ...circle, ...changes }] });
  expect(claim({})).toEqual([{ via: "contact", identifier: eva }]);
  expect(claim({ mac: "0".repeat(64) })).toEqual(unproven);
  expect(claim({ pubkey: key(9).pk })).toEqual(unproven);
  expect(claim({ mac: macOf(contact.macKey, [author.pk, me.pk, contact.key.pk], "contact") })).toEqual(unproven);

  // A friend is one without saying which, and nobody can count the friends of a friend.
  const fromFriend = prove([ownCircle, ownNumber, evaNumber, friend]);
  expect(fromFriend.circles.map(({ pubkey }) => pubkey)).toEqual([friendCircle.key.pk, contact.key.pk]);
  expect(fromFriend.friends.length).toBe(128);
  expect(prove([ownCircle]).friends).toEqual(fromFriend.friends);
  expect(check(fromFriend)).toEqual([{ via: "own" }, ...inCommon.slice(0, 2)]);
  expect(prove([ownCircle], []).friends.length).toBe(128);
  expect(check(prove([ownCircle], []))).toEqual(unproven);
  const [current] = network.own.map(required);
  const renewed = { ...network, own: [{ ...required(current), ...epochKeys(nobleSecp, root, "cd".repeat(16)) }, required(current)] };
  expect(check(prove([ownCircle]), me.pk, own, renewed)).toEqual(unproven);

  // For a friends-only offer no list is needed.
  const silent = { ...prove([ownMailbox]), friends: [] };
  expect(silent.circles).toEqual([]);
  const friendsOnly: OwnOffer = { ...own, audience: { to: "friends", clubs: [] } };
  expect(check(silent, me.pk, friendsOnly)).toEqual([{ via: "own" }]);
  expect(check(silent)).toEqual(unproven);
  // With a club in the audience, a silent request could come from a member who hides the club.
  const alsoInClub: OwnOffer = { ...friendsOnly, audience: { to: "friends", clubs: [club.key.pk] } };
  expect(check(silent, me.pk, alsoInClub)).toEqual(unproven);
  // Somebody I removed still has the old body key.
  const narrowed = { ...friendsOnly, generations: [generation, startEpoch([generation], RELAYS, NOW)] };
  expect(check(silent, me.pk, narrowed)).toEqual(unproven);
});

const offersIn = (count: number, by = reader) =>
  Array.from({ length: count }, (_, i): Arrival => ({
    offerPubkey: key(i + 1).pk,
    body: inBody,
    sentAt: NOW,
    reader: by,
  }));

test("a number saved by too many people is one row, but never my own number", () => {
  expect(crowdedCircles([...offersIn(30), ...offersIn(30)], NOW).size).toBe(0);
  expect(crowdedCircles(offersIn(31), NOW)).toEqual(new Set([contact.key.pk]));
  expect(crowdedCircles(offersIn(31), NOW + 15 * DAY).size).toBe(0);
  expect(crowdedCircles(offersIn(31, { ...reader, route: { via: "own number" } }), NOW).size).toBe(0);
});

const own: OwnOffer = { offer: bike, audience: { to: "friends of friends", clubs: [] }, generations: [generation] };

const pointers = (count: number): (Job["type"] | number)[][] => Array.from({ length: count }, () => ["pointer", 2]);

test("posting resumes where it stopped", () => {
  const done = new Map<string, number>();
  const summary = (offer: OwnOffer, reach = network, now = NOW) =>
    planPosting([offer], reach, done, now).map(({ type, relays }) => [type, relays.length]);
  const finish = (offer: OwnOffer, reach = network, now = NOW) => {
    for (const job of planPosting([offer], reach, done, now))
      for (const relay of job.relays) done.set(doneKey(job, relay), now);
  };
  expect(summary(own)).toEqual([["body", 2], ...pointers(3)]);

  // The app dies after the body reached one relay.
  const [first] = planPosting([own], network, done, NOW);
  done.set(doneKey(required(first), required(RELAYS[0])), NOW);
  expect(planPosting([own], network, done, NOW)[0]?.relays).toEqual([required(RELAYS[1])]);
  finish(own);
  expect(summary(own)).toEqual([]);

  const edited = { ...own, offer: reviseOffer(bike, { title: "Kolo" }, NOW) };
  expect(summary(edited)).toEqual([["body", 2]]);
  finish(edited);
  const friend = { ...required(network.friends[0]), circle: circleFromSecret(nobleSecp, key(80).sk) };
  const larger = { ...network, friends: [...network.friends, friend] };
  expect(summary(edited, larger)).toEqual(pointers(1));

  expect(summary(edited, network, NOW + 20 * DAY)).toEqual([]);
  const later = NOW + 21 * DAY;
  const renewed = { ...edited, offer: { ...edited.offer, expiresAt: later + DAY } };
  expect(summary(renewed, network, later)).toEqual([["body", 2], ...pointers(3)]);
  const ended = { ...edited, offer: reviseOffer(edited.offer, { status: "ended" }, NOW) };
  expect(summary(ended, larger)).toEqual([["body", 2]]);
  expect(summary(own, network, bike.expiresAt)).toEqual([]);

  // A new body key sends everything again to those who may still read, and ends the old one.
  const next = startEpoch([generation], RELAYS, NOW);
  const moved = { ...edited, generations: [generation, next] };
  const smaller = { ...network, contacts: [] };
  expect(summary(moved, smaller)).toEqual([["body", 2], ...pointers(2)]);
  const [movedBody, unlucky, ...others] = planPosting([moved], smaller, done, NOW);
  for (const job of others) for (const relay of job.relays) done.set(doneKey(job, relay), NOW);
  // The relays of one friend are down. The old key stays alive for that friend, but not for ever.
  expect(summary(moved, smaller)).toEqual([["body", 2], ...pointers(1)]);
  // While no relay has the new body, the old one is all that readers have.
  expect(summary(moved, smaller, next.time + DAY)).not.toContainEqual(["replaced", 2]);
  done.set(doneKey(required(movedBody), required(RELAYS[0])), NOW);
  expect(summary(moved, smaller, next.time + DAY)).toContainEqual(["replaced", 2]);
  done.set(doneKey(required(unlucky), required(RELAYS[0])), NOW);
  expect(summary(moved, smaller)).toContainEqual(["replaced", 2]);
  finish(moved, smaller);
  expect(summary(moved, smaller)).toEqual([]);
});

test("the edit of another device in the same second is posted too", () => {
  const edit = (title: string) => ({ ...own, offer: reviseOffer(bike, { title }, NOW) });
  const [posted] = planPosting([edit("Kolo")], network, new Map(), NOW);
  const done = new Map(RELAYS.map((relay) => [doneKey(required(posted), relay), NOW]));
  const isDue = (offer: OwnOffer) => planPosting([offer], network, done, NOW).some(({ type }) => type === "body");
  expect([isDue(edit("Kolo")), isDue(edit("Bicykl"))]).toEqual([false, true]);
});

test("a new body key is needed when somebody who has the current one must go", () => {
  const sentTo = targetsFor(own.audience, network);
  const [bodyJob] = planPosting([own], network, new Map(), NOW);
  const done = new Map(RELAYS.map((relay) => [doneKey(required(bodyJob), relay), NOW]));
  const needs = (offer = own, reach = network, relays = RELAYS) =>
    needsNewGeneration(offer, reach, relays, sentTo, done);
  expect(needs()).toBe(false);
  expect(needs({ ...own, generations: [] })).toBe(true);
  expect(needs(own, { ...network, friends: network.friends.slice(1) })).toBe(true);
  expect(needs(own, network, ["wss://new.example"])).toBe(true);
  expect(needs(own, network, [...RELAYS.toReversed(), "wss://new.example"])).toBe(false);
  expect(needs({ ...own, audience: { to: "friends", clubs: [] } })).toBe(true);
  const ended = reviseOffer(bike, { status: "ended" }, NOW);
  expect(needs({ ...own, offer: ended }, { ...network, friends: [] })).toBe(false);
  // Another phone removed somebody at the same time and its clock is behind. Both agree on the newest.
  const next = startEpoch([generation], RELAYS, NOW - DAY);
  expect(next.time).toBe(NOW + 1);

  // A friend changed the circle, because somebody left it. Nothing new goes to those people, so an edit is soon enough.
  const [first, ...rest] = network.friends;
  const circle = circleFromSecret(nobleSecp, key(91).sk);
  const changed = { ...network, friends: [{ ...required(first), circle, mailbox: key(90).pk }, ...rest] };
  expect(needs(own, changed)).toBe(false);
  expect(needs({ ...own, offer: reviseOffer(bike, { title: "Kolo" }, NOW) }, changed)).toBe(true);
  // Only the friend had the old mailbox.
  const friendsOnly: OwnOffer = { ...own, audience: { to: "friends", clubs: [] }, offer: reviseOffer(bike, { title: "Kolo" }, NOW) };
  expect(needsNewGeneration(friendsOnly, changed, RELAYS, targetsFor({ to: "friends", clubs: [] }, network), done)).toBe(false);
});

test("two devices that made the same revision end up with one version everywhere", () => {
  const [phone, laptop] = [
    reviseOffer(bike, { title: "4000" }, NOW + 3600),
    reviseOffer(bike, { title: "9000" }, NOW + 7200),
  ];
  // The phone posts later, because it was offline. The last edit still wins for readers, as in the synced storage.
  const wraps = [laptop, phone].map((offer, i) => {
    const job = required(planPosting([{ ...own, offer }], network, new Map(), NOW)[0]);
    return required(openWrap(nobleSecp, jobWrap(nobleSecp, root, job, NOW + 8000 + i), body, NOW + 9000).rumor);
  });
  const events = wraps.map((rumor) => required(parseBody(rumor, author.pk, body.pk, NOW + 9000)));
  expect(events.reduce<StoredOffer | null>(storeBody, null)?.version?.offer.title).toBe("9000");
  // Posting one of them does not count for the other.
  const jobs = planPosting([{ ...own, offer: phone }], network, new Map(), NOW);
  const done = new Map(jobs.flatMap((job) => job.relays.map((relay) => [doneKey(job, relay), NOW])));
  expect(planPosting([{ ...own, offer: phone }], network, done, NOW)).toEqual([]);
  expect(planPosting([{ ...own, offer: laptop }], network, done, NOW).map(({ type }) => type)).toEqual(["body"]);
});

test("one offer cannot make its readers follow many keys", () => {
  const many = Array.from({ length: 200 }, (_, i): Arrival => ({
    offerPubkey: author.pk,
    body: { ...inBody, key: { sk: body.sk, pk: String(i) } },
    sentAt: NOW + i,
    reader,
  }));
  expect(mergeArrivals(many).get(author.pk)?.bodies.map(({ key: { pk } }) => pk)).toEqual(["199", "198", "197"]);
});

test("jobs become wraps that their readers can open", () => {
  const next = startEpoch([generation], RELAYS, NOW);
  // A day later, when the end of the old key no longer waits for the pointers.
  const moved = { ...own, generations: [{ ...generation, time: NOW - 2 * DAY }, { ...next, time: NOW - DAY }] };
  const first = planPosting([moved], network, new Map(), NOW);
  const hasBody = new Map([[doneKey(required(first[0]), required(RELAYS[0])), NOW]]);
  const jobs = [...first, ...planPosting([moved], network, hasBody, NOW).filter(({ type }) => type === "replaced")];
  const open = (type: string, by: typeof body) => {
    const job = required(jobs.find((item) => item.type === type && (item.type !== "pointer" || item.target.pubkey === by.pk)));
    return required(openWrap(nobleSecp, jobWrap(nobleSecp, root, job, NOW), by, NOW).rumor);
  };
  const newBody = bodyKey(nobleSecp, root, bike.id, next.id);
  expect(arrive(open("pointer", contact.key))?.body.key).toEqual(newBody);
  expect(parseBody(open("body", newBody), author.pk, newBody.pk, NOW)?.version?.offer).toEqual(bike);
  expect(parseBody(open("replaced", body), author.pk, body.pk, NOW)?.version).toBeNull();
  const invalid = { ...required(jobs[0]), offer: { ...bike, title: "x".repeat(101) } };
  expect(() => jobWrap(nobleSecp, root, invalid, NOW)).toThrow("offer");
});

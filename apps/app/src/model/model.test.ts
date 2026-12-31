import assert from "node:assert/strict";
import { test } from "node:test";
import { type AudienceChoice, emptyDraft, draftProblems, type OfferDraft, possibleDraft, previewOf, readAmount, readPrice } from "./drafts";
import { activeFilters, applyFilters, type Filters, knownFilters, noFilters } from "./filters";
import { fillLines, toRows, type OfferCard } from "./market";
import { type FriendRow, friendsFirst } from "./people";
import { namesOf } from "./places";
import { premiumEffect, premiumOf, satsFor, withPremium } from "./prices";
import { changedTerms, NO_TERMS, safetyTips } from "./trade";
import { offers, taxiOffers } from "./demo/data/offers";
import { PLACES } from "./demo/data/places";

const rates: Readonly<Record<string, number>> = { CZK: 1_842_000, EUR: 73_800 };
const rateOf = (currency: string) => rates[currency] ?? null;
const none = noFilters("CZK");
const ids = (list: readonly OfferCard[]) => list.map(({ id }) => id);
const show = (filters: Partial<typeof none>) => ids(applyFilters(offers(), { ...none, ...filters }, rateOf));
const BRNO = { name: "Brno", cell: "u2ed4", distance: 5 };
const place = (name: string) => PLACES.find((item) => item.name === name) ?? assert.fail(name);

test("a town is found under its foreign name", () => {
  assert.deepEqual(namesOf("Praha 3, Žižkov").slice(1), ["Prague", "Prag"]);
  assert.deepEqual(namesOf("Prahatice"), ["Prahatice"]);
  assert.deepEqual(show({ search: "pilsen" }), show({ search: "plzeň" }));
});

test("chips are said from the reader's side and add up", () => {
  assert.deepEqual(show({ chips: ["sell bitcoin"] }), ["friend-buys-bitcoin"]);
  assert.deepEqual(show({ chips: ["buy bitcoin", "sell bitcoin"] }), ["eva-bitcoin", "friend-buys-bitcoin", "club-bitcoin"]);
});

test("search ignores accents and also reads places", () => {
  assert.deepEqual(show({ search: "zizkov lampa" }), ["lamp"]);
});

test("search finds the people and clubs that a card names", () => {
  const isKnownBy = (part: string) => ({ connections }: OfferCard) =>
    connections.some((one) => ("person" in one ? one.person.name : one.via === "club" ? one.name : "").toLowerCase().includes(part));
  const expected = ids(offers().filter((offer) => offer.status === "active" && isKnownBy("tom")(offer)));
  assert.ok(expected.length > 0);
  assert.deepEqual(expected.filter((id) => !show({ search: "tom" }).includes(id)), []);
});

test("price limits count in either order", () => {
  const price = { ...none.price, min: 500, max: 20_000 };
  assert.ok(show({ price }).length > 0);
  assert.deepEqual(show({ price: { ...price, min: price.max, max: price.min } }), show({ price }));
});

test("friends who have not answered are the last ones", () => {
  const friend = (name: string, isWaiting: boolean): FriendRow => ({ id: name, name, sources: ["qr"], isWaiting, leftOut: false });
  const sorted = [friend("Eva", true), friend("Žofie", false), friend("Adam", true), friend("Jan", false)].toSorted(friendsFirst);
  assert.deepEqual(sorted.map(({ name }) => name), ["Jan", "Žofie", "Adam", "Eva"]);
});

test("paused and ended offers show only among saved ones", () => {
  assert.ok(!show({}).includes("ended"));
  assert.deepEqual(show({ savedOnly: true }), ["eva-bitcoin", "translation", "ended", "paused"]);
});

test("a place finds offers whose circle reaches it", () => {
  assert.deepEqual(show({ near: { place: place("Trnava"), distance: 50 }, chips: ["sell bitcoin"] }), ["friend-buys-bitcoin"]);
  assert.deepEqual(show({ near: { place: place("Košice"), distance: 25 } }), []);
});

test("prices compare across currencies", () => {
  const price = { ...none.price, min: 300, max: 400 };
  assert.deepEqual(show({ price, chips: ["need a service"] }), ["haircut", "translation", "math"]);
  assert.deepEqual(show({ price: { ...none.price, freeOnly: true } }), ["moving-boxes"]);
});

test("offers without a price come last whatever the direction", () => {
  assert.equal(show({ sort: "lowest price" })[0], "moving-boxes");
  assert.equal(show({ sort: "lowest price" }).at(-1), "plumber-wanted");
  assert.equal(show({ sort: "highest price" }).at(-1), "plumber-wanted");
  assert.deepEqual(show({ sort: "lowest premium" }).slice(0, 3), ["friend-buys-bitcoin", "eva-bitcoin", "club-bitcoin"]);
});

test("each active filter can be taken off", () => {
  const filters = { ...none, chips: ["buy things", "sell things"], how: ["remote"] } as const;
  const active = activeFilters(filters);
  assert.equal(active.length, 3);
  assert.deepEqual(active[0]?.without, { ...filters, chips: ["sell things"] });
});

test("a crowded circle is one row and the other rows keep their object", () => {
  const all = [...offers(), ...taxiOffers()];
  const crowded = new Set(["contact-taxi"]);
  const rows = toRows(all, crowded);
  assert.equal(rows.length, offers().length + 1);
  const crowd = rows.at(-1);
  assert.ok(crowd?.type === "crowd" && crowd.count === 41 && crowd.avatars.length === 3);
  assert.equal(toRows(all, crowded)[0], rows[0]);
});

test("a crowd never leaves a hole beside it", () => {
  const all = toRows([...offers(), ...taxiOffers()], new Set(["contact-taxi"]));
  const [crowd = assert.fail(), ...others] = all.toReversed();
  const placeOf = (rows: typeof all, columns: number) => fillLines(rows, columns).indexOf(crowd);
  assert.equal(placeOf([others[0] ?? crowd, crowd, ...others.slice(1)], 2), 2);
  assert.equal(placeOf([others[0] ?? crowd, crowd, ...others.slice(1)], 1), 1);
  assert.equal(placeOf([crowd, ...others], 2), 0);
  assert.equal(fillLines(all, 2).length, all.length);
});

test("amounts are read as people type them", () => {
  assert.equal(readAmount("1 500,50"), "1500.50");
  assert.equal(readAmount("0012"), "12");
  assert.equal(readAmount("1 200."), "1200");
  for (const wrong of ["", "-1", "1.234.567", "12,345", "abc", ".", "1.."]) assert.equal(readAmount(wrong), null, wrong);
});

test("an empty draft names a problem in every step that needs an answer", () => {
  const draft = emptyDraft("CZK", "cs");
  assert.deepEqual([...new Set(draftProblems(draft).map(({ step }) => step))], ["type", "side", "price", "words", "where", "audience"]);
});

test("a free offer needs no payment, and a wrong range is named", () => {
  const base = { ...emptyDraft("CZK", "cs"), type: "item", side: "sell", title: "Krabice", remote: true, audience: { to: "friends", clubs: [] } } as const;
  assert.deepEqual(draftProblems({ ...base, price: { ...base.price, mode: "free" } }), []);
  const range = { ...base, payments: ["cash"], price: { ...base.price, mode: "range", min: "500", max: "100" } } as const;
  assert.deepEqual(draftProblems(range), [{ step: "price", reason: "min above max" }]);
  assert.equal(readPrice(range), null);
});

test("bitcoin has one amount or a range, and its network is not a way to pay", () => {
  const base = { ...emptyDraft("CZK", "cs"), type: "bitcoin", side: "sell", areas: [BRNO], audience: { to: "friends", clubs: [] } } as const;
  const price = { ...base.price, mode: "free", amount: "5 000" } as const;
  const problems = (payments: OfferDraft["payments"]) => draftProblems(possibleDraft({ ...base, price, payments }));
  assert.deepEqual(readPrice({ ...base, price }), { type: "bitcoin", min: "5000", max: "5000", currency: "CZK", premium: 0 });
  assert.deepEqual(problems([]), [{ step: "where", reason: "no network" }]);
  assert.deepEqual(problems(["lightning"]), []);
});

test("bitcoin is in person and for cash, whatever was chosen before", () => {
  const item = { ...emptyDraft("CZK", "cs"), type: "item", side: "sell", remote: true, payments: ["lightning", "other"] } as const;
  assert.deepEqual(possibleDraft(item), item);
  const bitcoin = possibleDraft({ ...item, type: "bitcoin" });
  assert.deepEqual([bitcoin.inPerson, bitcoin.remote, bitcoin.payments], [true, false, ["cash", "lightning"]]);
  assert.ok(draftProblems(bitcoin).some(({ reason }) => reason === "no area"));
});

test("a saved draft and saved filters may name a payment that is gone", () => {
  const payments = ["bank", "lightning"] as unknown as Filters["payments"];
  assert.deepEqual(possibleDraft({ ...emptyDraft("CZK", "cs"), type: "item", payments }).payments, ["other", "lightning"]);
  assert.deepEqual(knownFilters({ ...none, payments }).payments, ["lightning"]);
});

test("the preview shows how the chosen people are connected", () => {
  const known = { via: "friend of", circle: "eva", person: { id: "eva", name: "Eva", phone: null } } as const;
  const clubs = [{ circle: "bikes", name: "Kola" }];
  const draft = { ...emptyDraft("CZK", "cs"), type: "item", side: "sell", price: { ...emptyDraft("CZK", "cs").price, mode: "free" } } as const;
  const seen = (audience: AudienceChoice) => previewOf({ ...draft, audience }, { avatar: "", photo: null, known, clubs })?.connections[0]?.via;
  assert.equal(seen({ to: "friends", clubs: ["bikes"] }), "friend");
  assert.equal(seen({ to: "friends of friends", clubs: [] }), "friend of");
  assert.equal(seen({ to: null, clubs: ["bikes"] }), "club");
});

test("premium and satoshis", () => {
  assert.equal(premiumOf(withPremium(1_842_000, 1), 1_842_000), 1);
  assert.equal(satsFor(20_000, 2_000_000), 1_000_000);
  assert.equal(premiumEffect("sell", 2), "better price");
  assert.equal(premiumEffect("buy", 2), "faster deal");
});

test("a changed trade names what changed", () => {
  const before = { ...NO_TERMS, place: "Brno", time: 100, payments: ["cash", "lightning"] } as const;
  assert.deepEqual(changedTerms(before, { ...before, payments: ["lightning", "cash"] }), []);
  assert.deepEqual(changedTerms(before, { ...before, place: "Praha", time: 200 }), ["place", "time"]);
  const bitcoin = { ...before, price: { amount: "5000", currency: "CZK" }, sats: 250_000, rate: { amount: "2000000", currency: "CZK" } } as const;
  assert.deepEqual(changedTerms(bitcoin, { ...bitcoin, sats: 200_000, rate: { amount: "2500000", currency: "CZK" } }), ["rate"]);
  assert.deepEqual(changedTerms(bitcoin, { ...bitcoin, price: { amount: "6000", currency: "CZK" }, sats: 300_000 }), ["amount"]);
});

test("safety tips follow who pays", () => {
  const offer = { type: "bitcoin", side: "sell", areas: [{ name: "Brno", cell: "u2ed", distance: 5 }] } as const;
  const terms = { ...NO_TERMS, payments: ["cash", "onchain"] } as const;
  assert.deepEqual(safetyTips(offer, false, terms), ["meeting", "pays cash", "onchain"]);
  assert.deepEqual(safetyTips(offer, true, terms), ["meeting", "gets cash", "onchain"]);
  assert.deepEqual(safetyTips({ ...offer, areas: [] }, true, terms)[0], "meeting");
  assert.deepEqual(safetyTips({ ...offer, type: "item", areas: [] }, true, NO_TERMS), ["remote"]);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDraft, draftProblems, readAmount, readPrice } from "./drafts";
import { activeFilters, applyFilters, noFilters } from "./filters";
import { toRows, type OfferCard } from "./market";
import { premiumEffect, premiumOf, satsFor, withPremium } from "./prices";
import { changedTerms, NO_TERMS, safetyTips } from "./trade";
import { offers, taxiOffers } from "./demo/data/offers";
import { PLACES } from "./demo/data/places";

const rates: Readonly<Record<string, number>> = { CZK: 1_842_000, EUR: 73_800 };
const rateOf = (currency: string) => rates[currency] ?? null;
const none = noFilters("CZK");
const ids = (list: readonly OfferCard[]) => list.map(({ id }) => id);
const show = (filters: Partial<typeof none>) => ids(applyFilters(offers(), { ...none, ...filters }, rateOf));
const place = (name: string) => PLACES.find((item) => item.name === name) ?? assert.fail(name);

test("chips are said from the reader's side and add up", () => {
  assert.deepEqual(show({ chips: ["sell bitcoin"] }), ["friend-buys-bitcoin"]);
  assert.deepEqual(show({ chips: ["buy bitcoin", "sell bitcoin"] }), ["eva-bitcoin", "friend-buys-bitcoin", "club-bitcoin"]);
});

test("search ignores accents and also reads places", () => {
  assert.deepEqual(show({ search: "zizkov lampa" }), ["lamp"]);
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

test("premium and satoshis", () => {
  assert.equal(premiumOf(withPremium(1_842_000, 1), 1_842_000), 1);
  assert.equal(satsFor(20_000, 2_000_000), 1_000_000);
  assert.equal(premiumEffect("sell", 2), "better price");
  assert.equal(premiumEffect("buy", 2), "faster deal");
});

test("a changed trade names what changed", () => {
  const before = { ...NO_TERMS, place: "Brno", time: 100, payments: ["cash", "bank"] } as const;
  assert.deepEqual(changedTerms(before, { ...before, payments: ["bank", "cash"] }), []);
  assert.deepEqual(changedTerms(before, { ...before, place: "Praha", time: 200 }), ["place", "time"]);
});

test("safety tips follow who pays", () => {
  const offer = { type: "bitcoin", side: "sell", areas: [{ name: "Brno", cell: "u2ed", distance: 5 }] } as const;
  const terms = { ...NO_TERMS, payments: ["cash", "onchain"] } as const;
  assert.deepEqual(safetyTips(offer, false, terms), ["meeting", "pays cash", "onchain"]);
  assert.deepEqual(safetyTips(offer, true, terms), ["meeting", "gets cash", "onchain"]);
});

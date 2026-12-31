import assert from "node:assert/strict";
import { test } from "node:test";
import { createFormat } from "@/i18n/format";
import { termWords } from "@/i18n/tradeWords";
import { createTranslate } from "@/i18n/translate";
import { NO_TERMS, type TradeTerms } from "@/model/trade";
import { readTyped, type TypedTerms, typedFrom } from "./typedTerms";

const crowns = (amount: string) => ({ amount, currency: "CZK" });

/** Opens the form, types and reads it. */
const type = (typed: Partial<TypedTerms>, from: Partial<TradeTerms> = {}, isProposed = false) => {
  const start = { terms: { ...NO_TERMS, ...from }, isProposed };
  return readTyped({ ...typedFrom(start), ...typed }, { start, currency: "CZK", suggestedRate: "2000000" });
};

test("an amount alone gets the suggested price of bitcoin", () => {
  const { terms, problem } = type({ amount: "5000" });
  assert.equal(problem, null);
  assert.deepEqual([terms.price, terms.rate, terms.sats], [crowns("5000"), crowns("2000000"), 250_000]);
});

test("a typed price of bitcoin counts instead of the suggested one", () => {
  const { terms } = type({ amount: "5000", rate: "2500000" });
  assert.deepEqual([terms.rate, terms.sats], [crowns("2500000"), 200_000]);
});

test("a price of bitcoin needs an amount, also when the rest is enough for a proposal", () => {
  assert.equal(type({ rate: "1780000" }, { payments: ["cash"] }).problem, "rate without amount");
  assert.equal(type({ rate: "1780000" }, { payments: ["cash"] }, true).problem, "rate without amount");
  assert.equal(type({ amount: "" }, { price: crowns("5000"), rate: crowns("2000000") }, true).problem, "rate without amount");
});

test("what is no number is never left out in silence", () => {
  assert.equal(type({ amount: "five" }, { payments: ["cash"] }).problem, "bad amount");
  assert.equal(type({ rate: "a lot" }, { payments: ["cash"] }).problem, "bad rate");
  assert.equal(type({}).problem, "empty");
});

test("without a price of bitcoin a proposal has only the amount", () => {
  const { terms, problem } = type({ amount: "5000", rate: "" });
  assert.equal(problem, null);
  assert.deepEqual([terms.price, terms.rate, terms.sats], [crowns("5000"), null, null]);
});

test("a change of the place keeps the price as it was agreed", () => {
  const rounded = { price: crowns("5000"), rate: crowns("2000000"), sats: 250_001 };
  assert.deepEqual(type({ place: "Brno" }, rounded, true).terms, { ...NO_TERMS, ...rounded, place: "Brno" });

  const withoutRate = { price: crowns("5000") };
  assert.equal(typedFrom({ terms: { ...NO_TERMS, ...withoutRate }, isProposed: true }).rate, "");
  assert.deepEqual(type({ place: "Brno" }, withoutRate, true).terms, { ...NO_TERMS, ...withoutRate, place: "Brno" });
});

test("in the conversation a proposal of payments alone keeps the money and the network apart", () => {
  const t = createTranslate("en");
  const words = (payments: TradeTerms["payments"]) =>
    termWords({ language: "en", t, format: createFormat("en", t) }, { ...NO_TERMS, payments }).replaceAll("\u00a0", " ");
  assert.equal(words(["cash", "lightning", "onchain"]), "Cash · Lightning or on-chain");
  assert.equal(words(["cash"]), "Cash");
  assert.equal(words(["cash", "other"]), "Cash or other");
});

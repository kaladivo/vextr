import assert from "node:assert/strict";
import { test } from "node:test";
import { offers as demoOffers } from "@/model/demo/data/offers";
import { NO_TERMS, type TradeTerms } from "@/model/trade";
import { createFormat } from "./format";
import { termLines, termWords } from "./tradeWords";
import { createTranslate, type Language, keepTogether } from "./translate";

const plain = (text: string) => text.replaceAll("\u00a0", " ");

const i18n = (language: Language) => {
  const t = createTranslate(language);
  return { language, t, format: createFormat(language, t) };
};
const en = i18n("en");
const cs = i18n("cs");
const sk = i18n("sk");

test("plural forms", () => {
  const offers = (count: number) => plain(cs.t("market.resultCount", { count }));
  const forms = [1, 2, 5, 1.5].map(offers);
  assert.equal(new Set(forms.map((text) => text.replace(/[\d,]+/, ""))).size >= 3, true);
  assert.equal(plain(en.t("market.resultCount", { count: 1 })), "1 offer");
  assert.equal(plain(en.t("market.resultCount", { count: 1200 })), "1 200 offers");
});

test("amounts", () => {
  assert.equal(plain(cs.format.money(250_000, "CZK")), "250 000 Kč");
  assert.equal(plain(cs.format.money(14.5, "EUR")), "14,50 €");
  assert.equal(plain(en.format.aboutBitcoin(542_900)), "0.0054 BTC");
  assert.equal(plain(en.format.aboutBitcoin(13_430_000)), "0.134 BTC");
  assert.equal(plain(sk.format.bitcoin(150_000_000)), "1,5 BTC");
  assert.equal(plain(en.format.number(-0.001)), "0.00");
});

test("dates", () => {
  const date = new Date(2027, 0, 4, 17, 30).getTime() / 1000;
  assert.equal(plain(en.format.dayTime(date)), "Mon 4 Jan, 17:30");
  assert.equal(plain(cs.format.dayTime(date)), "po 4. 1. 17:30");
  assert.equal(plain(sk.format.weekdayTime(date)), "po 17:30");
  assert.equal(plain(en.format.when(date, date + 8 * 3600)), "4 Jan");
  assert.equal(plain(en.format.when(date, date)), "17:30");
});

test("a date at the end of a sentence", () => {
  const date = cs.format.day(new Date(2027, 0, 9).getTime() / 1000);
  assert.match(plain(cs.t("newOffer.myOffer.autoRenewNote", { date })), /vyprší 9\. 1\.$/);
});

test("lists", () => {
  assert.equal(plain(en.format.terms(["Cash", "Bank transfer", "Lightning"])), "Cash, bank transfer and Lightning");
  assert.equal(plain(cs.format.terms(["Čeština", "Angličtina"])), "Čeština a angličtina");
});

test("words that stay on one line", () => {
  assert.equal(keepTogether("k večeru v Brně za 10 000 Kč"), "k\u00a0večeru v\u00a0Brně za 10\u00a0000\u00a0Kč");
  assert.equal(keepTogether("10 000 – 250 000 Kč"), "10\u00a0000\u00a0– 250\u00a0000\u00a0Kč");
});

test("a first proposal says the exact bitcoin and what the offer says instead", () => {
  const [bitcoin = assert.fail()] = demoOffers().filter(({ type, side }) => type === "bitcoin" && side === "sell");
  const offer = { ...bitcoin, mine: false, price: { type: "bitcoin", min: "1000", max: "5000", currency: "CZK", premium: 0 } } as const;
  const linesFor = (terms: Partial<TradeTerms>) =>
    termLines(en, { offer, trade: { state: "proposed", id: "1", by: "me", terms: { ...NO_TERMS, ...terms }, previous: null, changed: [] } }, null);
  const [amount, , , payment, network] = linesFor({ price: { amount: "8000", currency: "CZK" }, sats: 434_311, payments: ["cash", "bank", "lightning"] });
  assert.equal(plain(amount?.note ?? ""), "0.00434311 BTC");
  assert.match(plain(amount?.was ?? ""), /^In the offer: 1 000/);
  assert.equal(plain(payment?.value ?? ""), "Cash or bank transfer");
  assert.equal(network?.value, "Lightning");
  assert.equal(linesFor({ price: { amount: "3000", currency: "CZK" } })[0]?.was, undefined);
});

test("a proposal of payments alone keeps the money and the network apart", () => {
  const words = (payments: TradeTerms["payments"]) => termWords(en, { ...NO_TERMS, payments });
  assert.equal(plain(words(["cash", "bank", "lightning"])), "Cash or bank transfer · Lightning");
  assert.equal(plain(words(["cash", "bank"])), "Cash or bank transfer");
});

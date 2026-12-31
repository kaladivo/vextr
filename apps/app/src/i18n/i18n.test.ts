import assert from "node:assert/strict";
import { test } from "node:test";
import { offers as demoOffers } from "@/model/demo/data/offers";
import { through } from "@/model/demo/data/people";
import type { Connection } from "@/model/shared";
import { NO_TERMS, type TradeTerms } from "@/model/trade";
import { createFormat } from "./format";
import { agreeWords, termLines, termWords } from "./tradeWords";
import { createTranslate, type Language, keepTogether } from "./translate";
import { reachWords, sideWord } from "./words";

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
  assert.equal(sk.format.weekday(date), "po");
  assert.equal(plain(en.format.when(date, date + 8 * 3600)), "4 Jan");
  assert.equal(plain(en.format.when(date, date)), "17:30");
});

test("a date at the end of a sentence", () => {
  const date = cs.format.day(new Date(2027, 0, 9).getTime() / 1000);
  assert.match(plain(cs.t("newOffer.myOffer.autoRenewNote", { date })), /vyprší 9\. 1\.$/);
});

test("lists", () => {
  assert.equal(plain(en.format.terms(["Cash", "On-chain", "Lightning"])), "Cash, on-chain and Lightning");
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
  const [amount, , , payment, network] = linesFor({ price: { amount: "8000", currency: "CZK" }, sats: 434_311, payments: ["cash", "lightning"] });
  assert.equal(plain(amount?.note ?? ""), "0.00434311 BTC");
  assert.match(plain(amount?.was ?? ""), /^In the offer: 1 000/);
  assert.equal(plain(payment?.value ?? ""), "Cash");
  assert.equal(network?.value, "Lightning");
  assert.equal(linesFor({ price: { amount: "3000", currency: "CZK" } })[0]?.was, undefined);
});

test("a meeting has its date, and what changed is said only while an answer is due", () => {
  const [offer = assert.fail()] = demoOffers();
  const at = (day: number) => new Date(2027, 0, day, 17, 15).getTime() / 1000;
  const [previous, terms] = [1, 8].map((day): TradeTerms => ({ ...NO_TERMS, time: at(day) })) as [TradeTerms, TradeTerms];
  assert.equal(plain(agreeWords(cs, terms)), "Souhlasím: pá 8. 1. 17:15");
  assert.equal(plain(termWords(en, terms)), "Fri 8 Jan, 17:15");
  const timeIn = (state: "changed" | "agreed" | "done") =>
    termLines(en, { offer: { ...offer, mine: false }, trade: { state, id: "1", by: "them", terms, previous, changed: ["time"] } }, null).find(({ term }) => term === "time");
  assert.equal(plain(timeIn("changed")?.was ?? ""), "Was Fri 1 Jan, 17:15");
  for (const state of ["agreed", "done"] as const) assert.partialDeepStrictEqual(timeIn(state), { changed: null, was: undefined });
});

test("a card names two people in common and counts the rest", () => {
  const { friend, myNumber, friendOf, contact, bitcoiners } = through;
  const [marek, tomas, sam, kuba] = ["marek", "tomas", "sam", "kuba"].map(friendOf) as [Connection, Connection, Connection, Connection];
  const [eva, jana, lucie] = ["eva", "jana", "lucie"].map(contact) as [Connection, Connection, Connection];
  const reads = (connections: readonly Connection[], ...expected: readonly [en: string, cs: string, sk: string]) =>
    assert.deepEqual(
      [en, cs, sk].map((language) => {
        const { connection, more } = reachWords(language, connections);
        return plain([connection, more].filter(Boolean).join(" "));
      }),
      expected,
    );

  reads([marek], "Also a friend of Marek", "Společný kamarád: Marek", "Spoločný kamarát: Marek");
  const friends = ["Friends in common: Marek, Tomáš", "Společní kamarádi: Marek, Tomáš", "Spoloční kamaráti: Marek, Tomáš"] as const;
  reads([marek, tomas], ...friends);
  reads([marek, tomas, sam], `${friends[0]} +1 more`, `${friends[1]} +1 další`, `${friends[2]} +1 ďalšie`);
  reads([marek, tomas, sam, kuba, eva], `${friends[0]} +3 more`, `${friends[1]} +3 další`, `${friends[2]} +3 ďalšie`);
  reads([marek, tomas, eva], `${friends[0]} +1 shared number`, `${friends[1]} +1 společný kontakt`, `${friends[2]} +1 spoločný kontakt`);
  reads([marek, tomas, eva, jana], `${friends[0]} +2 shared numbers`, `${friends[1]} +2 společné kontakty`, `${friends[2]} +2 spoločné kontakty`);
  reads([marek, eva, bitcoiners], "Also a friend of Marek +2 more", "Společný kamarád: Marek +2 další", "Spoločný kamarát: Marek +2 ďalšie");
  reads([marek, tomas, bitcoiners], `${friends[0]} +1 more`, `${friends[1]} +1 další`, `${friends[2]} +1 ďalšie`);

  reads([eva], "You both have Eva's number", "Oba máte v kontaktech: Eva", "Obaja máte v kontaktoch: Eva");
  const numbers = ["You both have numbers of Eva and Jana", "Oba máte v kontaktech: Eva, Jana", "Obaja máte v kontaktoch: Eva, Jana"] as const;
  reads([eva, jana], ...numbers);
  reads([eva, jana, lucie], `${numbers[0]} +1 shared number`, `${numbers[1]} +1 společný kontakt`, `${numbers[2]} +1 spoločný kontakt`);
  reads([eva, jana, bitcoiners], `${numbers[0]} +1 more`, `${numbers[1]} +1 další`, `${numbers[2]} +1 ďalšie`);

  reads([friend, marek, tomas], "Your friend +2 more", "Tvůj kamarád +2 další", "Tvoj kamarát +2 ďalšie");
  const five = [eva, jana, lucie, contact("taxi"), contact("boss")];
  reads([myNumber, ...five], "Has your number +5 shared numbers", "Má tvoje číslo +5 společných kontaktů", "Má tvoje číslo +5 spoločných kontaktov");
  reads([bitcoiners], "In Brno Bitcoin klub", "Společný klub: Brno Bitcoin klub", "Spoločný klub: Brno Bitcoin klub");
});

test("nobody sells or buys what is free", () => {
  const words = (offer: Parameters<typeof sideWord>[1]) => [en, cs, sk].map((language) => sideWord(language, offer));
  const free = { type: "free" } as const;
  assert.deepEqual(words({ type: "item", side: "sell", price: free }), ["Gives away", "Daruje", "Daruje"]);
  assert.deepEqual(words({ type: "item", side: "buy", price: free }), ["Needs", "Hledá", "Hľadá"]);
  assert.deepEqual(words({ type: "service", side: "sell", price: free }), ["Offers", "Nabízí", "Ponúka"]);
  assert.deepEqual(words({ type: "item", side: "sell", price: { type: "ask" } }), ["Sells", "Prodává", "Predáva"]);
});

test("the number of a friend in common is not counted as one more person", () => {
  const { friendOf, contact } = through;
  const both = [friendOf("marek"), friendOf("tomas"), contact("marek"), contact("eva")];
  assert.equal(reachWords(en, both).more, "+1 shared number");
  assert.equal(reachWords(en, [friendOf("marek"), contact("marek")]).more, undefined);
});

import type { Chat, ChatOffer } from "@/model/chats";
import { moneyOf, networksOf } from "@/model/drafts";
import { premiumOf } from "@/model/prices";
import type { Money, OfferPrice, Payment } from "@/model/shared";
import type { Trade, TradeTerm, TradeTerms } from "@/model/trade";
import type { TermLine, TradeState } from "@/ui/chat/Trade";
import type { I18n } from ".";
import { bitcoinQuestions, offerPaymentWords, paymentWords, premiumWords, priceWords } from "./words";

/** Whose turn it is, for the block and the strip in the chat. */
export const tradeState = (trade: Trade): TradeState => {
  switch (trade.state) {
    case "none":
      return "nothingYet";
    case "proposed":
      return trade.by === "me" ? "youProposed" : "theyProposed";
    case "changed":
      if (trade.by === "me") return "youProposed";
      return trade.changed.length > 0 ? "changed" : "theyProposed";
    case "agreed":
    case "done":
      return trade.state;
  }
};

const moneyWords = ({ format }: I18n, money: Money | null) => money && format.money(Number(money.amount), money.currency);

const sameDay = (one: number, other: number) =>
  new Date(one * 1000).toDateString() === new Date(other * 1000).toDateString();

const timeInLine = ({ format }: I18n, time: number) => format.dayTime(time).replaceAll(" ", "\u00a0");

/** Of a time on the same day only the hour is news. */
const timeBefore = (i18n: I18n, before: number, now: number | null) =>
  now !== null && sameDay(before, now) ? i18n.format.time(before) : timeInLine(i18n, before);

/** Exact, because this is what one of them sends. Another rate changes it, while the price in money stays. */
const bitcoinWords = ({ t, format }: I18n, sats: number | null, before: number | null) => {
  if (sats === null) return undefined;
  const amount = format.bitcoin(sats);
  return before === null || before === sats ? amount : t("chats.trade.bitcoinWas", { amount, was: format.bitcoin(before) });
};

/** The first proposal has nothing before it but the offer. */
const isOutsideOffer = (offered: OfferPrice, { price }: TradeTerms) => {
  if (!price || !("currency" in offered) || ("per" in offered && offered.per) || offered.currency !== price.currency) return false;
  const [min, max] = offered.type === "amount" ? [offered.amount, offered.amount] : [offered.min, offered.max];
  return Number(price.amount) < Number(min) || Number(price.amount) > Number(max);
};

/** The terms, and for bitcoin the rate and both ways to pay. `market` is the price of one bitcoin now, or null when nobody knows it. */
export const termLines = (
  i18n: I18n,
  { offer, trade }: Pick<Chat, "offer" | "trade">,
  market: number | null,
): readonly TermLine[] => {
  if (trade.state === "none") return [];
  const { t, format } = i18n;
  const { terms, changed } = trade;
  const isWaiting = trade.state === "proposed" || trade.state === "changed";
  const previous = isWaiting ? trade.previous : null;
  const { rate, time } = terms;
  const notSet = t("chats.trade.notSet");
  const line = (
    term: TradeTerm,
    label: string,
    value: string | null | false,
    before: string | null | false,
    note?: string,
  ): TermLine => {
    const isChanged = previous && changed.includes(term) && value !== before;
    const was = isChanged ? t("chats.trade.was", { value: before || notSet }) : undefined;
    return { term, label, value: value || notSet, note, changed: isChanged, was };
  };
  const ways = (label: string, waysOf: (paid: Pick<ChatOffer, "type" | "payments">) => readonly Payment[]) => {
    const words = ({ payments }: TradeTerms) => paymentWords(i18n, waysOf({ type: offer.type, payments }), "or");
    return line("payment", label, words(terms), previous && words(previous));
  };
  const label = (term: TradeTerm) => t(`chats.trade.fields.${term}`);
  const pays = (offer.side === "sell") !== offer.mine;
  const currency = (terms.price ?? rate)?.currency ?? ("currency" in offer.price ? offer.price.currency : null);
  const questions = offer.type === "bitcoin" && currency && bitcoinQuestions(i18n, { pays, currency });
  const amount = line(
    "amount",
    label("amount"),
    moneyWords(i18n, terms.price),
    previous && moneyWords(i18n, previous.price),
    bitcoinWords(i18n, terms.sats, previous?.sats ?? null),
  );
  const isAnotherPrice = trade.state === "proposed" && !previous && isOutsideOffer(offer.price, terms);
  return [
    isAnotherPrice ? { ...amount, changed: true, was: t("chats.trade.inOffer", { value: priceWords(i18n, offer.price) }) } : amount,
    ...(rate || previous?.rate
      ? [
          line(
            "rate",
            t("chats.trade.sheet.pricePerBitcoin"),
            moneyWords(i18n, rate),
            previous && moneyWords(i18n, previous.rate),
            rate && market !== null ? premiumWords(i18n, premiumOf(Number(rate.amount), market)) : undefined,
          ),
        ]
      : []),
    line("place", label("place"), terms.place, previous && previous.place),
    line(
      "time",
      label("time"),
      time !== null && format.dayTime(time),
      previous !== null && previous.time !== null && timeBefore(i18n, previous.time, time),
    ),
    ...(questions ? [ways(questions.money, moneyOf), { ...ways(questions.network, networksOf), icon: "bolt" as const }] : [ways(label("payment"), moneyOf)]),
  ];
};

/** "4 200 Kč, Sat 9 Jan, 14:30, Brno", for a line of the conversation. */
export const termWords = (i18n: I18n, { price, sats, time, place, payments }: TradeTerms) =>
  [moneyWords(i18n, price), sats !== null && i18n.format.bitcoin(sats), time !== null && timeInLine(i18n, time), place]
    .filter(Boolean)
    .join(", ") || offerPaymentWords(i18n, { type: "bitcoin", payments }, "or");

/** "Agree to 10 000 Kč, Mon 4 Jan, 17:30" */
export const agreeWords = (i18n: I18n, { price, time }: Pick<TradeTerms, "price" | "time">) => {
  const { t } = i18n;
  const terms = [
    moneyWords(i18n, price),
    time !== null && timeInLine(i18n, time),
  ].filter(Boolean);
  return terms.length > 0 ? t("chats.trade.agreeTo", { terms: terms.join(", ") }) : t("chats.trade.sheet.agreeButton");
};

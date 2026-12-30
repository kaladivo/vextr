import { premiumOf, TRADE_TERMS, type Trade, type TradeTerm, type TradeTerms } from "@/model";
import type { TermLine, TradeState } from "@/ui/chat/Trade";
import type { I18n } from ".";
import { paymentWords, premiumWords } from "./words";

/** Whose turn it is, for the block and the strip in the chat. */
export const tradeState = (trade: Trade): TradeState => {
  switch (trade.state) {
    case "none":
      return "nothingYet";
    case "proposed":
      return trade.by === "me" ? "youProposed" : "theyProposed";
    case "changed":
      return trade.by === "me" ? "youProposed" : "changed";
    case "agreed":
    case "done":
      return trade.state;
  }
};

const said = {
  amount: ({ format }: I18n, { price }: TradeTerms) => price && format.money(Number(price.amount), price.currency),
  place: (_: I18n, { place }: TradeTerms) => place,
  time: ({ format }: I18n, { time }: TradeTerms) => time !== null && format.dayTime(time),
  payment: (i18n: I18n, { payments }: TradeTerms) => payments.length > 0 && paymentWords(i18n, payments),
} as const satisfies Record<TradeTerm, (i18n: I18n, terms: TradeTerms) => string | false | null>;

const sameDay = (one: number, other: number) =>
  new Date(one * 1000).toDateString() === new Date(other * 1000).toDateString();

/** What a changed term was before. Of a time on the same day only the hour is news. */
const saidBefore = (i18n: I18n, term: TradeTerm, previous: TradeTerms, { time }: TradeTerms) => {
  if (term !== "time" || previous.time === null) return said[term](i18n, previous);
  if (time !== null && sameDay(previous.time, time)) return i18n.format.time(previous.time);
  return i18n.format.dayTime(previous.time).replaceAll(" ", "\u00a0");
};

/** "1% over market, about 0.0054 BTC" */
const rateWords = (i18n: I18n, terms: TradeTerms, market: number | null) => {
  const { t, format } = i18n;
  if (terms.sats === null || terms.rate === null) return undefined;
  const rate = Number(terms.rate.amount);
  return t("chats.trade.rateLine", {
    rate:
      market === null
        ? `1\u00a0BTC = ${format.money(rate, terms.rate.currency)}`
        : premiumWords(i18n, premiumOf(rate, market)),
    amount: format.roundBitcoin(terms.sats),
  });
};

/** The four terms. `market` is the price of one bitcoin now, or null when nobody knows it. */
export const termLines = (i18n: I18n, trade: Trade, market: number | null): readonly TermLine[] => {
  if (trade.state === "none") return [];
  const { terms, previous, changed } = trade;
  const notSet = i18n.t("chats.trade.notSet");
  return TRADE_TERMS.map((term) => {
    const isChanged = changed.includes(term);
    return {
      term,
      label: i18n.t(`chats.trade.fields.${term}`),
      value: said[term](i18n, terms) || notSet,
      note: term === "amount" ? rateWords(i18n, terms, market) : undefined,
      changed: previous && isChanged,
      was: previous && isChanged ? saidBefore(i18n, term, previous, terms) || notSet : undefined,
    };
  });
};

/** "Agree to 10 000 Kč, Mon 17:30" */
export const agreeWords = ({ t, format }: I18n, { price, time }: Pick<TradeTerms, "price" | "time">) => {
  const terms = [
    price && format.money(Number(price.amount), price.currency),
    time !== null && format.weekdayTime(time),
  ].filter(Boolean);
  return terms.length > 0 ? t("chats.trade.agreeTo", { terms: terms.join(", ") }) : t("chats.trade.sheet.agreeButton");
};

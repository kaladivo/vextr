import { readAmount } from "@/model/drafts";
import { satsFor } from "@/model/prices";
import type { Payment, Seconds } from "@/model/shared";
import { NO_TERMS, type TradeTerms } from "@/model/trade";

/** What stands in the form. */
export type TypedTerms = {
  readonly amount: string;
  /** Null until somebody types one. An amount gets the suggested price then. */
  readonly rate: string | null;
  readonly place: string;
  readonly time: Seconds | null;
  readonly payments: readonly Payment[];
};

type Start = {
  /** What the offer or the last proposal says. */
  readonly terms: TradeTerms;
  readonly isProposed: boolean;
};

export const typedFrom = ({ terms: { price, rate, place, time, payments }, isProposed }: Start): TypedTerms => ({
  amount: price?.amount ?? "",
  // A proposal without a price of bitcoin must not get one that nobody chose.
  rate: rate?.amount ?? (isProposed && price ? "" : null),
  place: place ?? "",
  time,
  payments,
});

/** Null when it is no amount, or zero. */
const toAmount = (typed: string) => {
  const amount = readAmount(typed);
  return Number(amount) > 0 ? amount : null;
};

/** Exactly what the preview explains and the button sends, and what is wrong with it. */
export const readTyped = (
  typed: TypedTerms,
  { start, currency, suggestedRate }: { readonly start: Start; readonly currency: string; readonly suggestedRate: string },
) => {
  const [amount, rate] = [typed.amount.trim(), typed.rate?.trim() ?? ""];
  const price = toAmount(amount);
  const perBitcoin = toAmount(typed.rate ?? suggestedRate);
  const before = start.terms;
  // The other side may have rounded the bitcoin in another way, which is no change of the price.
  const isSamePrice =
    start.isProposed && amount === (before.price?.amount ?? "") && rate === (before.rate?.amount ?? "");
  const typedPrice = price !== null && {
    price: { amount: price, currency },
    ...(perBitcoin !== null && {
      sats: satsFor(Number(price), Number(perBitcoin)),
      rate: { amount: perBitcoin, currency },
    }),
  };
  const terms: TradeTerms = {
    ...NO_TERMS,
    ...(isSamePrice ? { price: before.price, sats: before.sats, rate: before.rate } : typedPrice),
    place: typed.place.trim() || null,
    time: typed.time,
    payments: typed.payments,
  };
  const isEmpty = !terms.price && !terms.place && terms.time === null && terms.payments.length === 0;
  const problem =
    amount !== "" && price === null
      ? "bad amount"
      : rate !== "" && perBitcoin === null
        ? "bad rate"
        : rate !== "" && price === null && !isSamePrice
          ? "rate without amount"
          : isEmpty
            ? "empty"
            : null;
  return { terms, problem } as const;
};

export type TermsProblem = NonNullable<ReturnType<typeof readTyped>["problem"]>;

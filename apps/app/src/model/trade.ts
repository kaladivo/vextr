import { sorted } from "./list";
import { toBitcoin } from "./prices";
import type { Id, Money, OfferSummary, Payment, Seconds } from "./shared";

/** All terms together are one proposal. Null and an empty list mean "not said". */
export type TradeTerms = {
  readonly price: Money | null;
  /** Only for bitcoin: how much of it, and the price of one bitcoin they agree on. */
  readonly sats: number | null;
  readonly rate: Money | null;
  readonly place: string | null;
  readonly time: Seconds | null;
  readonly payments: readonly Payment[];
};

export const TRADE_TERMS = ["amount", "rate", "place", "time", "payment"] as const;
export type TradeTerm = (typeof TRADE_TERMS)[number];

export type Trade =
  | { readonly state: "none" }
  | {
      /**
       * `proposed` and `changed` wait for the side that did not write them. `changed` means that both had agreed to
       * something before. `done` is a note for this account, the other side does not learn about it.
       */
      readonly state: "proposed" | "changed" | "agreed" | "done";
      readonly by: "me" | "them";
      /** Names exactly these terms. */
      readonly id: Id;
      readonly terms: TradeTerms;
      readonly previous: TradeTerms | null;
      /** Compared with `previous`. */
      readonly changed: readonly TradeTerm[];
    };

export const NO_TERMS: TradeTerms = { price: null, sats: null, rate: null, place: null, time: null, payments: [] };

export function changedTerms(previous: TradeTerms | null, terms: TradeTerms): readonly TradeTerm[] {
  if (!previous) return [];
  const parts = ({ price, sats, rate, place, time, payments }: TradeTerms): Record<TradeTerm, unknown> => ({
    // Another rate always makes another amount of bitcoin, and only the rate is news then.
    amount: [price?.amount, price?.currency, isSameMoney(previous.rate, terms.rate) && sats],
    rate: [rate?.amount, rate?.currency],
    place,
    time,
    payment: sorted(payments, (a, b) => (a < b ? -1 : 1)),
  });
  const [before, after] = [parts(previous), parts(terms)];
  return TRADE_TERMS.filter((term) => JSON.stringify(before[term]) !== JSON.stringify(after[term]));
}

const isSameMoney = (one: Money | null, other: Money | null) =>
  one?.amount === other?.amount && one?.currency === other?.currency;

/** Null when no price was agreed on. The amount of bitcoin, for people. */
export function bitcoinIn({ sats }: TradeTerms): number | null {
  return sats === null ? null : toBitcoin(sats);
}

export type SafetyTip =
  /** Meet in a busy place, tell a friend. */
  | "meeting"
  /** I pay cash for bitcoin: hand it over when the bitcoin arrives. */
  | "pays cash"
  /** I send bitcoin for cash: count it first. */
  | "gets cash"
  /** Agree on confirmations. */
  | "onchain"
  | "remote";

/** `isMine`: I wrote the offer. */
export function safetyTips(
  { type, side, areas }: Pick<OfferSummary, "type" | "side" | "areas">,
  isMine: boolean,
  { payments }: TradeTerms,
): readonly SafetyTip[] {
  const iSell = (side === "sell") === isMine;
  const tips: (SafetyTip | false)[] = [
    type === "bitcoin" || areas.length > 0 ? "meeting" : "remote",
    type === "bitcoin" && payments.includes("cash") && (iSell ? "gets cash" : "pays cash"),
    payments.includes("onchain") && "onchain",
  ];
  return tips.filter((tip) => tip !== false);
}

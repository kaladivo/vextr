import type { PricesModel, Rate } from "../prices";
import type { RateOf } from "../filters";
import { MINUTE, now } from "./data/make";
import type { DemoState } from "./state";
import { useDemo } from "./store";

const PER_BITCOIN: Readonly<Record<string, number>> = { CZK: 1_842_000, EUR: 73_800, USD: 79_900 };

export const rateOf =
  ({ rate }: DemoState): RateOf =>
  (currency) =>
    rate === "known" ? (PER_BITCOIN[currency] ?? null) : null;

function rateFor(state: DemoState, currency: string): Rate {
  if (state.rate === "loading") return { state: "loading" };
  const perBitcoin = rateOf(state)(currency);
  return perBitcoin === null ? { state: "unknown" } : { state: "known", perBitcoin, at: now() - 2 * MINUTE };
}

export const prices: PricesModel = {
  useRate: (currency) => useDemo(rateFor, currency),
};

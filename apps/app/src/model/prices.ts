import type { Seconds, Side } from "./shared";

export type Rate =
  | { readonly state: "loading" }
  | { readonly state: "known"; readonly perBitcoin: number; readonly at: Seconds }
  /** No price source answered. Offers can still be made with a premium. */
  | { readonly state: "unknown" };

export type PricesModel = {
  useRate(currency: string): Rate;
};

const SATS = 100_000_000;

export function withPremium(perBitcoin: number, premium: number): number {
  return perBitcoin * (1 + premium / 100);
}

/** One decimal place, as it is shown. */
export function premiumOf(price: number, perBitcoin: number): number {
  return Math.round((price / perBitcoin - 1) * 1000) / 10;
}

export function satsFor(amount: number, perBitcoin: number): number {
  return Math.round((amount / perBitcoin) * SATS);
}

export function toBitcoin(sats: number): number {
  return sats / SATS;
}

/** What a premium means for the author of the offer. */
export function premiumEffect(side: Side, premium: number): "at market" | "better price" | "faster deal" {
  if (premium === 0) return "at market";
  return premium > 0 === (side === "sell") ? "better price" : "faster deal";
}

const EXTREME_PREMIUM = 10;

/** Far enough from the market to be a mistake in the direction. */
export function isExtreme(premium: number): boolean {
  return Math.abs(premium) >= EXTREME_PREMIUM;
}

import { check, readText } from "./parse";

/** A decimal in text, such as "1500" or "99.90". Never a float, so both sides see the same digits. */
export type Decimal = string;

export type Money = { readonly amount: Decimal; readonly currency: string };

export function readDecimal(value: unknown, what: string): Decimal {
  const text = readText(value, what, 24);
  check(/^(0|[1-9]\d{0,11})(\.\d{1,8})?$/.test(text), what);
  return text;
}

/** ISO 4217, or BTC and SAT. */
export function readCurrency(value: unknown): string {
  const text = readText(value, "currency", 4);
  check(/^[A-Z]{3,4}$/.test(text), "currency");
  return text;
}

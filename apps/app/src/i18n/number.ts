import type { Language } from "./translate";

const NBSP = "\u00a0";

export type NumberOptions = {
  readonly decimals?: number;
  /** Drops zeros at the end of the decimals. */
  readonly trim?: boolean;
};

/** Hermes and browsers disagree about digit grouping, so it is done here: 1 842 000 in every language. */
export const number = (
  language: Language,
  value: number,
  { decimals = Number.isInteger(value) ? 0 : 2, trim = false }: NumberOptions = {},
): string => {
  const [whole = "0", fraction = ""] = Math.abs(value).toFixed(decimals).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, NBSP);
  const kept = trim ? fraction.replace(/0+$/, "") : fraction;
  const point = language === "en" ? "." : ",";
  const digits = kept === "" ? grouped : grouped + point + kept;
  const isNegative = value < 0 && /[1-9]/.test(digits);
  return isNegative ? `\u2212${digits}` : digits;
};

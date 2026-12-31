export type NumberPlans = typeof import("@vextr/phone-numbers");

/** Those of all countries are large, so they load only where somebody needs them. Null without a connection. */
export const loadNumberPlans = (): Promise<NumberPlans | null> => import("@vextr/phone-numbers").catch(() => null);

/** One digit, two, or else three. */
const CALLING_CODE = /^\+(1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|\d{3})/;

/** "+420777123456" in groups of three, and never with a single digit at the end. */
export function formatNumber(number: string): string {
  const [code = ""] = CALLING_CODE.exec(number) ?? [];
  return `${code} ${number.slice(code.length).replace(/(\d{3})(?=\d{2})/g, "$1 ")}`;
}

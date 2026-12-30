import { isPersonalNumber, telIdentifier, type TelIdentifier } from "@vextr/core";

/** "+420777123456" as people write it. */
export function formatNumber(number: string): string {
  const [, code = "", rest = number.replace(/^\+/, "")] = /^\+(420|421)(\d+)$/.exec(number) ?? [];
  if (!code) return number;
  return `+${code} ${rest.replace(/(\d{3})(?=\d)/g, "$1 ")}`;
}

/** Czech and Slovak numbers have nine digits and no trunk prefix, except that Slovaks write a leading zero. */
const LOCAL = /^0?\d{9}$/;

/** A number from an address book as everyone writes it, or null when it cannot connect people: short codes, toll-free lines. */
export function readNumber(typed: string, callingCode: string): TelIdentifier | null {
  // An extension belongs to a company line.
  const text = typed.replace(/[,;pwx#].*$/i, "").replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
  const isCzechoslovak = callingCode === "420" || callingCode === "421";
  if (isCzechoslovak && !/^(\+|00)/.test(text)) {
    const code = /^42[01]\d{9}$/.test(text);
    if (!code && !LOCAL.test(text)) return null;
    return personal(telIdentifier(code ? `+${text}` : text, callingCode));
  }
  return personal(telIdentifier(text, callingCode));
}

const personal = (identifier: TelIdentifier | null) => (identifier && isPersonalNumber(identifier) ? identifier : null);

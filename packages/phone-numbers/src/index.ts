import {
  getCountries,
  getCountryCallingCode,
  isSupportedCountry,
  parseIncompletePhoneNumber,
  parsePhoneNumberFromString as parse,
  type CountryCode,
  type PhoneNumber,
} from "libphonenumber-js/max";

/** The two letters of ISO 3166, such as "CZ". */
export type Country = CountryCode;
/** E.164. One phone has exactly one, because identifiers, limits and contact circles are made from it. */
export type E164 = `+${string}`;

export const countries: readonly { readonly id: Country; readonly callingCode: E164 }[] =
  getCountries().map((id) => ({ id, callingCode: `+${getCountryCallingCode(id)}` }));

export const isCountry = (id: string | null | undefined): id is Country =>
  id != null && isSupportedCountry(id);

/** Of several countries with one calling code, `getCountries` does not name these first. */
const MAIN: ReadonlySet<Country> = new Set(["US", "RU", "FI", "MA", "GP", "CW"]);

/** Of a number with a calling code, also while it is typed. Until more digits tell, +1 is the United States. */
export function countryOf(typed: string): Country | null {
  const digits = digitsOf(typed);
  const exact = parse(digits)?.country;
  if (exact) return exact;
  const possible = countries.filter(({ callingCode }) => digits.startsWith(callingCode));
  return (possible.find(({ id }) => MAIN.has(id)) ?? possible[0])?.id ?? null;
}

type Type = ReturnType<PhoneNumber["getType"]>;
const MOBILE: readonly Type[] = ["MOBILE", "FIXED_LINE_OR_MOBILE"];
/** Toll-free, premium and company numbers sit in many address books and would connect strangers. */
const PERSONAL: readonly Type[] = [...MOBILE, "FIXED_LINE", "VOIP", "PERSONAL_NUMBER"];

/** The number of a contact, however it was saved. `country` is for a number without a calling code. */
export const readPersonal = (typed: string, country?: Country) => read(typed, PERSONAL, country);

/** Can get a text message, as far as the number plan tells, and none that costs extra. */
export const readMobile = (typed: string, country?: Country) => read(typed, MOBILE, country);

function read(typed: string, types: readonly Type[], country?: Country): E164 | null {
  const typedNumber = parse(digitsOf(typed), country);
  if (!typedNumber) return null;
  const phone = [typedNumber.number, withoutZero(typedNumber)]
    .map((number) => parse(withOneSpelling(number)))
    .find((found) => found?.isValid());
  return phone && !phone.isNonGeographic() && types.includes(phone.getType()) ? phone.number as E164 : null;
}

/**
 * Up to the first letter, because an extension after it belongs to a company line.
 * Czechs and Slovaks save each other's numbers without the plus, too.
 */
const digitsOf = (typed: string) =>
  parseIncompletePhoneNumber(typed.normalize("NFKC").match(/[+\p{Nd}][^\p{L},;#]*/u)?.[0] ?? "")
    .replace(/^(00|(?=42[01]\d{9}$))/, "+");

/** Many people write a zero that their country does not use, or no longer uses. */
const withoutZero = ({ countryCallingCode, nationalNumber }: PhoneNumber) =>
  `+${countryCallingCode}${nationalNumber.replace(/^0/, "")}`;

/** Mexico, Argentina and Palestine have a second way to write a mobile number for calls from abroad. Both reach the same phone. */
const withOneSpelling = (number: string) =>
  number
    .replace(/^\+521(?=\d{10}$)/, "+52")
    .replace(/^\+54(?=[1-3]\d{9}$)/, "+549")
    .replace(/^\+972(?=5[69]\d{7}$)/, "+970");

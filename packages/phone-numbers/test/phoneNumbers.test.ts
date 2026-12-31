import { expect, test } from "bun:test";
import examples from "libphonenumber-js/examples.mobile.json";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { countries, countryOf, isCountry, readMobile, readPersonal, type Country } from "../src/index";

/** Czech and Slovak identifiers from before the library must stay as they were. */
test.each<[string, Country, string | null]>([
  ["777 123 456", "CZ", "+420777123456"],
  ["0777 123 456", "CZ", "+420777123456"],
  ["420777123456", "CZ", "+420777123456"],
  ["00420 777 123 456", "CZ", "+420777123456"],
  ["+420 (0)777 123 456", "CZ", "+420777123456"],
  ["212 345 678", "CZ", "+420212345678"],
  ["0905 123 456", "SK", "+421905123456"],
  ["905 123 456", "SK", "+421905123456"],
  ["421905123456", "SK", "+421905123456"],
  ["+421 905 123 456", "CZ", "+421905123456"],
  ["421905123456", "CZ", "+421905123456"],
  ["420777123456", "SK", "+420777123456"],
  ["(02) 2212 3456", "SK", "+421222123456"],
  ["0905 123 456", "CZ", null],
])("%p in %s is %p", (typed, country, number) => {
  expect(readPersonal(typed, country)).toBe(number as never);
});

test.each<[string, string, Country | "", string]>([
  ["Italy keeps its zero", "06 1234 5678", "IT", "+390612345678"],
  ["Italy keeps its zero", "+39 06 1234 5678", "", "+390612345678"],
  ["an old Italian mobile number", "0347 123 4567", "IT", "+393471234567"],
  ["Argentina from abroad", "+54 9 11 2345 6789", "", "+5491123456789"],
  ["Argentina without the 9", "+54 11 2345 6789", "", "+5491123456789"],
  ["Argentina at home", "011 15-2345-6789", "AR", "+5491123456789"],
  ["Argentina without the 15", "11 2345-6789", "AR", "+5491123456789"],
  ["Mexico today", "55 1234 5678", "MX", "+525512345678"],
  ["Mexico before 2019", "+52 1 55 1234 5678", "", "+525512345678"],
  ["Palestine by the code of Israel", "+972 59 212 3456", "", "+970592123456"],
  ["Palestine at home", "056 212 3456", "IL", "+970562123456"],
  ["Israel", "+972 50 212 3456", "", "+972502123456"],
  ["the European 00 in America", "00 420 777 123 456", "US", "+420777123456"],
  ["wide characters", "＋６５ 9234 5678", "DE", "+6592345678"],
  ["Britain", "+44 (0)7400 123456", "", "+447400123456"],
  ["Germany", "0151 23456789", "DE", "+4915123456789"],
  ["Russia", "8 (912) 345-67-89", "RU", "+79123456789"],
  ["America", "(201) 555-0123", "US", "+12015550123"],
  ["America with its 1", "1 201 555 0123", "CA", "+12015550123"],
  ["Arabic digits", "٠٥١٢٣٤٥٦٧٨", "SA", "+966512345678"],
  ["an extension", "777123456,,12", "CZ", "+420777123456"],
  ["an extension", "777 123 456 ext. 12", "CZ", "+420777123456"],
  ["an extension", "777 123 456 klapka 12", "CZ", "+420777123456"],
  ["an extension", "+420777123456;ext=1", "", "+420777123456"],
  ["a note", "777 123 456 (práce)", "CZ", "+420777123456"],
  ["marks for the direction of the text", "\u202a+420 777 123 456\u202c", "", "+420777123456"],
])("%s: %s", (_, typed, country, number) => {
  expect(readPersonal(typed, country || undefined)).toBe(number as never);
});

test("every country has one spelling for a mobile number, however it is written", () => {
  for (const { id, callingCode } of countries) {
    const number = readMobile(`${callingCode}${examples[id]}`);
    const phone = parsePhoneNumberFromString(number ?? "");
    if (!number || !phone) throw new Error(`No mobile number in ${id}`);
    const spellings = [number, number.replace("+", "00"), phone.formatInternational(), phone.formatNational()];
    expect([id, ...spellings.map((spelling) => readMobile(spelling, id))]).toEqual([id, ...spellings.map(() => number)]);
    expect([id, readPersonal(number)]).toEqual([id, number]);
  }
});

test("codes go only to phones, and not to numbers that cost extra", () => {
  const refused = {
    "toll-free": "+420800123456",
    premium: "+420900123456",
    "shared cost": "+420840123456",
    "a landline": "+420212345678",
    "a British personal number": "+447012345678",
    "American toll-free": "+18005550100",
    "a satellite phone": "+881612345678",
    "another satellite phone": "+870773111632",
    "international toll-free": "+80012345678",
    "international premium": "+979123456789",
    "an unknown country": "+999123456789",
    "too long": "+4207771234567",
    "too short": "+42077712345",
  };
  expect(Object.entries(refused).filter(([, number]) => readMobile(number))).toEqual([]);
});

test("numbers that many people save connect nobody", () => {
  const shared = ["112", "14111", "116111", "800 123 456", "844 123 456", "900 123 456", "+421 800 123 456", "+1 800 555 0100", "+800 1234 5678", "Eva", ""];
  expect(shared.filter((typed) => readPersonal(typed, "CZ"))).toEqual([]);
});

test("the calling code tells the country while the number is typed", () => {
  const typed = { "+4": null, "+420": "CZ", "+421 9": "SK", "00420 7": "CZ", "+1": "US", "+1 604 555 0123": "CA", "+7": "RU", "+7 701": "KZ", "+44": "GB", "+358": "FI", "777": null };
  for (const [text, country] of Object.entries(typed)) expect([text, countryOf(text)]).toEqual([text, country as Country]);
});

test("each calling code starts with one of its countries", () => {
  for (const { callingCode } of countries) expect(countryOf(callingCode)).not.toBeNull();
  expect(["CZ", "XX", null].map(isCountry)).toEqual([true, false, false]);
});

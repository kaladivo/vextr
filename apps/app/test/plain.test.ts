import { expect, mock, test } from "bun:test";
import { signal } from "@preact/signals-core";
import { countries, countryOf } from "@vextr/phone-numbers";
import { telIdentifier } from "@/engine/phoneNumbers";
import { readMarks, writeMarks } from "@/engine/marks";
import { readCards } from "@/engine/vcf";
import { countryNames } from "@/i18n/countryNames";
import { countryNames as namesOnPhones } from "@/i18n/countryNames.native";
import { formatNumber } from "@/model/phoneNumbers";
import { findCountries, listCountries } from "@/screens/start-people/bring/countrySearch";

mock.module("react", () => ({ useSyncExternalStore: (_: unknown, read: () => unknown) => read(), useEffect() {}, useLayoutEffect() {} }));
const { createLoop, share, until } = await import("@/engine/reactive");
const { fetchRates } = await import("@/engine/prices");

test("a file of contacts from old and new phones", () => {
  const cards = readCards(
    [
      "BEGIN:VCARD",
      "VERSION:2.1",
      "N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Nov=C3=A1k;Ji=C5=99=",
      "=C3=AD;;;",
      "TEL;CELL:777 123 456",
      "END:VCARD",
      "BEGIN:VCARD",
      "VERSION:3.0",
      "PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRgABAQ",
      " AAAQABAAD==",
      "item1.TEL;type=\"cell,voice\":+421 905 123 456",
      "FN:Eva\\, sestra",
      "TEL;VALUE=uri:tel:+420-601-000-001",
      "END:VCARD",
    ].join("\r\n"),
  );
  expect(cards).toEqual([
    { name: "Jiří Novák", numbers: ["777 123 456"] },
    { name: "Eva, sestra", numbers: ["+421 905 123 456", "+420-601-000-001"] },
  ]);
  expect(readCards("name,number")).toBeNull();
});

test("numbers are easy to read, and keep their identifier", () => {
  expect(formatNumber("+420777123456")).toBe("+420 777 123 456");
  expect(formatNumber("+4915123456789")).toBe("+49 151 234 567 89");
  expect(formatNumber("+12015550123")).toBe("+1 201 555 0123");
  expect(telIdentifier("+1 201 555 0123")).toBe("tel:+12015550123");
  for (const { callingCode } of countries) expect(formatNumber(`${callingCode}123456`)).toBe(`${callingCode} 123 456`);
});

test("a country is found by its name, its code and its letters", () => {
  const all = listCountries({ own: "SK", all: countries, of: countryOf }, countryNames("cs"));
  const find = (search: string) => findCountries(all, search, countryOf).map(({ id }) => id);
  expect(find("").slice(0, 2)).toEqual(["SK", "AF"]);
  expect(find("nemec")).toEqual(["DE"]);
  expect(find("+49")).toEqual(["DE"]);
  expect(find("0049")).toEqual(["DE"]);
  expect(find("420")).toEqual(["CZ"]);
  expect(find("de")[0]).toBe("DE");
  expect(find("1")[0]).toBe("US");
  expect(find("xyz")).toEqual([]);
});

test("phones have a name for every country, too", () => {
  for (const language of ["en", "cs", "sk"] as const) {
    const nameOf = namesOnPhones(language);
    expect(countries.filter(({ id }) => nameOf(id) === id)).toEqual([]);
  }
});

test("marks keep a set of numbers", () => {
  const all = [0, 7, 8, 130, 499];
  expect(readMarks(writeMarks(all))).toEqual(all);
  expect(readMarks("")).toEqual([]);
});

test("equal parts keep their objects", () => {
  const before = { rows: [{ id: 1 }, { id: 2 }], count: 2 };
  expect(share(before, structuredClone(before))).toBe(before);
  const after = share(before, { rows: [{ id: 1 }, { id: 3 }], count: 2 });
  expect(after.rows[0]).toBe(before.rows[0] as { id: number });
  expect(after.rows[1]).toEqual({ id: 3 });
});

test("a loop runs once for many calls and tries again after an error", async () => {
  let runs = 0;
  const loop = createLoop(async () => {
    runs++;
    if (runs === 1) throw new Error("offline");
    return true;
  }, { retry: 5 });
  loop.wake();
  loop.wake();
  await Bun.sleep(40);
  expect(runs).toBe(2);
  loop.wake();
  loop.stop();
  await Bun.sleep(10);
  expect(runs).toBe(2);
});

test("waiting ends with the value or with the time", async () => {
  const isReady = signal(false);
  setTimeout(() => (isReady.value = true), 5);
  expect(await until(() => isReady.value, 1000)).toBe(true);
  expect(await until(() => false, 5)).toBe(false);
});

test("every price source is read", async () => {
  const answers: Record<string, unknown> = {
    "api.coinbase.com": { data: { currency: "BTC", rates: { CZK: "2100000.5", XXX: "none" } } },
    "api.yadio.io": { BTC: { CZK: 2_100_000.5 }, base: "BTC" },
    "blockchain.info": { CZK: { last: 2_100_000.5, symbol: "CZK" } },
  };
  const real = globalThis.fetch;
  globalThis.fetch = Object.assign(async (url: string | URL | Request) => Response.json(answers[new URL(String(url)).host]), { preconnect() {} });
  for (const host of Object.keys(answers)) expect(await fetchRates(`https://${host}`)).toEqual({ CZK: 2_100_000.5 });
  globalThis.fetch = real;
});

import { expect, mock, test } from "bun:test";
import { signal } from "@preact/signals-core";
import { formatNumber, readNumber } from "@/engine/phoneNumbers";
import { readMarks, writeMarks } from "@/engine/marks";
import { readCards } from "@/engine/vcf";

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

test.each([
  ["777 123 456", "tel:+420777123456"],
  ["00420 777 123 456", "tel:+420777123456"],
  ["420777123456", "tel:+420777123456"],
  ["+44 (0)20 7946 0958", "tel:+442079460958"],
  ["777123456,,12", "tel:+420777123456"],
  ["112", null],
  ["800 123 456", null],
  ["1188", null],
  ["", null],
])("the number %p", (typed, identifier) => {
  expect(readNumber(typed, "420") as string | null).toBe(identifier);
});

test("numbers are easy to read", () => {
  expect(formatNumber("+420777123456")).toBe("+420 777 123 456");
  expect(formatNumber("+4915112345678")).toBe("+4915112345678");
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

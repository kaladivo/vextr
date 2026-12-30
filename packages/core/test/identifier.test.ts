import { expect, test } from "bun:test";
import { isPersonalNumber, nostrIdentifier, parseIdentifier, telIdentifier, toNpub } from "../src/index";

test("reads phone numbers as people write them", () => {
  const cases: [string, string | undefined, string | null][] = [
    ["+420 777 123 456", undefined, "tel:+420777123456"],
    ["00420777123456", undefined, "tel:+420777123456"],
    ["777-123-456", "420", "tel:+420777123456"],
    ["0905 123 456", "421", "tel:+421905123456"],
    ["(02) 1234 5678", "421", "tel:+421212345678"],
    ["06 1234 5678", "39", "tel:+390612345678"],
    ["777 123 456", undefined, null],
    ["+0777123456", undefined, null],
    ["Eva", "420", null],
    ["+420777123456;ext=1", undefined, null],
    ["", "420", null],
  ];
  for (const [input, callingCode, expected] of cases) expect(telIdentifier(input, callingCode)).toBe(expected as never);
});

function isPersonal(input: string): boolean {
  const identifier = telIdentifier(input, "420");
  return identifier !== null && isPersonalNumber(identifier);
}

test("skips numbers that many people save", () => {
  const personal = [
    "777123456",
    "212345678",
    "+421 905 123 456",
    "+421 906 123 456",
    "+49 8031 123456",
    "+1 212 555 0100",
  ];
  const shared = [
    "112",
    "14111",
    "116111",
    "800 123 456",
    "844 123 456",
    "900 123 456",
    "+421 800 123 456",
    "+1 800 555 0100",
    "+800 1234 5678",
  ];
  expect(personal.filter((input) => !isPersonal(input))).toEqual([]);
  expect(shared.filter(isPersonal)).toEqual([]);
});

test("reads nostr identities and never a secret key", () => {
  const pubkey = "17162c921dc4d2518f9a101db33695df1afb56ab82f5ff3e5da6eec3ca5cd917";
  const npub = toNpub(pubkey);
  for (const input of [npub, `nostr:${npub}`, npub.toUpperCase(), pubkey, ` ${npub}\n`]) {
    expect(nostrIdentifier(input)).toBe(`nostr:${pubkey}`);
  }
  expect(nostrIdentifier("nsec10allq0gjx7fddtzef0ax00mdps9t2kmtrldkyjfs8l5xruwvh2dq0lhhkp")).toBeNull();
  expect(nostrIdentifier(`${npub}x`)).toBeNull();
});

test("only canonical identifiers pass", () => {
  expect(parseIdentifier("tel:+420777123456")).toBe("tel:+420777123456");
  for (const value of [
    "tel:420777123456",
    "tel:+420 777123456",
    "TEL:+420777123456",
    `nostr:${"AB".repeat(32)}`,
    5,
    null,
  ]) {
    expect(parseIdentifier(value)).toBeNull();
  }
});

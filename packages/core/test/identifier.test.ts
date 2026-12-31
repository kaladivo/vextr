import { expect, test } from "bun:test";
import { nostrIdentifier, parseIdentifier, toNpub } from "../src/index";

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

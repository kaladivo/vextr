import { expect, test } from "bun:test";
import { verifyEvent as nostrToolsVerify } from "nostr-tools/pure";
import { keyPair, nobleSecp, parseEvent, parseRumor, type Secp } from "../src/index";
import { signEvent, toRumor, verifyEvent } from "../src/event";

const key = keyPair(nobleSecp, new Uint8Array(32).fill(7));
const template = { kind: 14, created_at: 1_700_000_000, tags: [["p", "x"]], content: 'čau "\n\u0001 🚲' };

test("signs events other nostr software accepts", () => {
  const event = signEvent(nobleSecp, template, key);
  expect(verifyEvent(nobleSecp, event)).toBe(true);
  expect(nostrToolsVerify({ ...event, tags: event.tags.map((tag) => [...tag]) })).toBe(true);
});

test("detects any change", () => {
  const event = signEvent(nobleSecp, template, key);
  expect(verifyEvent(nobleSecp, { ...event, content: "x" })).toBe(false);
  expect(verifyEvent(nobleSecp, { ...event, id: "0".repeat(64) })).toBe(false);
  expect(verifyEvent(nobleSecp, { ...event, sig: "0".repeat(128) })).toBe(false);
  expect(verifyEvent(nobleSecp, { ...event, pubkey: "f".repeat(64) })).toBe(false);
});

test("remembers what passed, not what failed", () => {
  let checks = 0;
  const counting: Secp = { ...nobleSecp, verify: (...args) => (checks++, nobleSecp.verify(...args)) };
  const event = signEvent(nobleSecp, template, key);
  const forged = { ...event, sig: "0".repeat(128) };
  expect([event, event, forged, forged].map((item) => verifyEvent(counting, item))).toEqual([true, true, false, false]);
  expect(checks).toBe(3);
  const throwing: Secp = { ...nobleSecp, verify: () => { throw new Error("native"); } };
  expect(verifyEvent(throwing, { ...event })).toBe(false);
});

test("parses only well-formed events and keeps only known fields", () => {
  const event = signEvent(nobleSecp, template, key);
  expect(parseEvent(JSON.parse(JSON.stringify({ ...event, extra: 1 })))).toEqual(event);
  const broken = [
    null,
    [],
    "x",
    { ...event, id: event.id.toUpperCase() },
    { ...event, kind: 1.5 },
    { ...event, kind: 70000 },
    { ...event, created_at: "1" },
    { ...event, tags: [[]] },
    { ...event, tags: [["p", null]] },
    { ...event, sig: undefined },
  ];
  for (const value of broken) expect(parseEvent(value)).toBeNull();
});

test("a rumor must have the right id and no signature", () => {
  const rumor = toRumor(template, key.pk);
  expect(parseRumor(rumor)).toEqual(rumor);
  expect(parseRumor({ ...rumor, content: "x" })).toBeNull();
  expect(parseRumor(signEvent(nobleSecp, template, key))).toBeNull();
});

test("an event may have thousands of tags, because its author decides", () => {
  const tags = Array.from({ length: 3000 }, (_, i) => ["p", String(i)]);
  const event = signEvent(nobleSecp, { ...template, tags, content: "x".repeat(200_000) }, key);
  expect(parseEvent(JSON.parse(JSON.stringify(event)))).toEqual(event);
});

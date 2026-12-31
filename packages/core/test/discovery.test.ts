import { expect, test } from "bun:test";
import {
  buildDiscovery,
  buildDiscoveryRemoval,
  DAY,
  discoveryTime,
  foreignStatements,
  nobleSecp,
  parseAttestation,
  parseDiscovery,
  resolveDiscoveries,
  type NostrEvent,
} from "../src/index";
import { signEvent, verifyEvent } from "../src/event";
import { createDirectory } from "./directory";
import { key, NOW, RELAYS, required } from "./fixtures";

const directory = createDirectory("verify.example.com");
const trusted = [directory.attester];
const eva = "tel:+420777123456" as const;
const [mine, thief] = [key(1), key(2)];
const attestation = directory.attest(mine.pk, eva, NOW);
const event = buildDiscovery(nobleSecp, mine, attestation, RELAYS, NOW);
const parse = (value: NostrEvent, now = NOW) => parseDiscovery(nobleSecp, value, trusted, now);

test("a published key is found by its hash", () => {
  expect(parse(event)).toMatchObject({ pubkey: mine.pk, hash: directory.hashOf(eva), relays: RELAYS });
  expect(JSON.stringify(event)).not.toContain("777123456");
});

test("rejects everything that does not add up", () => {
  const resign = (change: Partial<NostrEvent>, signer = mine) => signEvent(nobleSecp, { ...event, ...change }, signer);
  const other = directory.attest(mine.pk, "tel:+420777000000", NOW);
  const bad = [
    { ...event, created_at: NOW + 1 },
    resign({}, thief),
    resign({ kind: 30399 }),
    resign({ content: "{}" }),
    resign({ content: "not json" }),
    resign({ content: JSON.stringify(other.event) }),
    resign({ tags: event.tags.filter(([name]) => name !== "relay") }),
    resign({ tags: event.tags.map((tag) => (tag[0] === "expiration" ? ["expiration", String(NOW + 9)] : tag)) }),
  ];
  for (const value of bad) expect(parse(value)).toBeNull();
  expect(parseDiscovery(nobleSecp, event, [], NOW)).toBeNull();
  expect(parseDiscovery(nobleSecp, event, [{ ...directory.attester, pubkey: thief.pk }], NOW)).toBeNull();
  expect(parse(event, NOW + 365 * DAY)).toBeNull();
});

const read = (value: unknown, now = NOW) => parseAttestation(nobleSecp, value, trusted, now);

test("attestations expire and age", () => {
  expect(read(attestation.event)).toEqual(attestation);
  expect(read({ ...attestation.event, content: "x" })).toBeNull();
  expect(read(attestation.event, NOW - DAY)).toBeNull();
  const renewed = directory.attest(mine.pk, eva, NOW - 700 * DAY, NOW).event;
  expect(read(renewed)).not.toBeNull();
  expect(read(renewed, NOW + 40 * DAY)).toBeNull();
});

test("the last real verification wins, in any order", () => {
  const discover = (owner: typeof mine, verifiedAt: number, issuedAt: number, createdAt = issuedAt) =>
    required(
      parse(buildDiscovery(nobleSecp, owner, directory.attest(owner.pk, eva, verifiedAt, issuedAt), RELAYS, createdAt)),
    );
  const oldButRenewed = discover(mine, NOW - 100, NOW);
  const newHolder = discover(thief, NOW - 50, NOW - 50);
  const hash = directory.hashOf(eva);
  for (const list of [
    [oldButRenewed, newHolder],
    [newHolder, oldButRenewed],
  ]) {
    expect(resolveDiscoveries(list).get(hash)?.pubkey).toBe(thief.pk);
  }
  const republished = discover(thief, NOW - 50, NOW - 50, NOW - 10);
  for (const list of [
    [republished, newHolder],
    [newHolder, republished],
  ]) {
    expect(resolveDiscoveries(list).get(hash)).toBe(republished);
  }
  const [own, other] = [oldButRenewed.attestation, newHolder.attestation];
  expect(foreignStatements([own], [own, other])).toEqual([other]);
  // Whoever had the number before me is no reason to worry.
  expect(foreignStatements([other], [own, other])).toEqual([]);
  // Two of one day are equal, and friends find the one that won.
  const twin = discover(thief, NOW - 100, NOW).attestation;
  expect(foreignStatements([own], [twin])).toEqual([twin]);
});

test("the removal takes the place of the event for as long as that one is valid", () => {
  const time = discoveryTime(NOW, event.created_at);
  const removal = buildDiscoveryRemoval(nobleSecp, mine, attestation, time);
  expect(removal).toMatchObject({ kind: event.kind, pubkey: event.pubkey, content: "" });
  expect(removal.tags).toEqual([["d", attestation.hash], ["expiration", String(attestation.expiresAt)]]);
  expect(removal.created_at).toBeGreaterThan(event.created_at);
  expect(verifyEvent(nobleSecp, removal)).toBe(true);
  expect(parse(removal)).toBeNull();
});

test("the time of an event tells only the day, and is not the same for everybody", () => {
  const midnight = NOW - (NOW % DAY);
  const times = Array.from({ length: 100 }, () => discoveryTime(NOW, midnight - 2 * DAY));
  expect(new Set(times).size).toBeGreaterThan(90);
  for (const time of times) {
    expect(time).toBeLessThan(midnight);
    expect(time).toBeGreaterThanOrEqual(midnight - DAY);
  }
  expect(discoveryTime(NOW, midnight + 5)).toBe(midnight + 6);
});

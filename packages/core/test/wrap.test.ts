import { expect, test } from "bun:test";
import { unwrapEvent } from "nostr-tools/nip59";
import { DAY, KIND, nobleSecp, openWrap, parseEvent, type EventTemplate, type NostrEvent } from "../src/index";
import { signEvent, toRumor } from "../src/event";
import { conversationKey, nip44Encrypt } from "../src/nip44";
import { wrapRumor } from "../src/wrap";
import { key, NOW } from "./fixtures";

const [ana, ben, cyril, once] = [key(1), key(2), key(3), key(4)];
const message: EventTemplate = { kind: 14, created_at: NOW, tags: [["p", ben.pk]], content: "Ahoj" };

/** Builds a wrap by hand, so each layer can be wrong on purpose. */
function forge(
  change: {
    seal?: (seal: EventTemplate) => EventTemplate;
    sealed?: unknown;
    broken?: (seal: NostrEvent) => NostrEvent;
  } = {},
) {
  const sealed = change.sealed ?? toRumor(message, ana.pk);
  const template = {
    kind: KIND.seal,
    created_at: NOW,
    tags: [],
    content: nip44Encrypt(JSON.stringify(sealed), conversationKey(nobleSecp, ana, ben.pk)),
  };
  const seal = signEvent(nobleSecp, change.seal?.(template) ?? template, ana);
  const content = nip44Encrypt(JSON.stringify(change.broken?.(seal) ?? seal), conversationKey(nobleSecp, once, ben.pk));
  return signEvent(nobleSecp, { kind: KIND.wrap, created_at: NOW, tags: [["p", ben.pk]], content }, once);
}

const open = (wrap: NostrEvent, reader = ben, now = NOW) => openWrap(nobleSecp, wrap, reader, now);

test("round trip, also with nostr-tools as the reader", () => {
  const { wrap, rumor } = wrapRumor(nobleSecp, message, { author: ana, to: ben.pk, now: NOW });
  expect(open(wrap)).toEqual({ rumor, error: null });
  expect(rumor.pubkey).toBe(ana.pk);
  expect(unwrapEvent({ ...wrap, tags: wrap.tags.map((tag) => [...tag]) }, ben.sk).content).toBe("Ahoj");
});

test("the outside shows only the recipient", () => {
  const wraps = Array.from(
    { length: 5 },
    () => wrapRumor(nobleSecp, message, { author: ana, to: ben.pk, now: NOW }).wrap,
  );
  expect(new Set(wraps.map(({ pubkey }) => pubkey)).size).toBe(5);
  for (const wrap of wraps) {
    expect(JSON.stringify(wrap)).not.toContain(ana.pk);
    expect(wrap.tags).toEqual([["p", ben.pk]]);
    expect(wrap.created_at).toBeWithin(NOW - 2 * DAY, NOW + 1);
  }
});

test("a hand-built wrap passes, so the failures below have the stated cause", () => {
  expect(open(forge()).error).toBeNull();
  expect(open(forge({ seal: (seal) => ({ ...seal, tags: [["expiration", String(NOW + 9)]] }) })).error).toBeNull();
});

test("every receiver check", () => {
  const rumor = toRumor(message, ana.pk);
  const wrap = forge();
  const other = signEvent(nobleSecp, { ...message, kind: KIND.seal, tags: [] }, cyril);
  const cases: [NostrEvent, string][] = [
    [{ ...wrap, kind: 14 }, "not a wrap"],
    [{ ...wrap, content: "A".repeat(65_537) }, "too large"],
    [{ ...wrap, tags: [["p", cyril.pk]] }, "other recipient"],
    [{ ...wrap, created_at: NOW + 1 }, "wrap signature"],
    [{ ...wrap, sig: "00".repeat(64) }, "wrap signature"],
    [signEvent(nobleSecp, { ...wrap, content: "junk" }, once), "wrap content"],
    [signEvent(nobleSecp, wrap, cyril), "wrap content"],
    [forge({ seal: (seal) => ({ ...seal, kind: 1 }) }), "seal"],
    [forge({ seal: (seal) => ({ ...seal, tags: [["p", ben.pk]] }) }), "seal"],
    [forge({ broken: (seal) => ({ ...seal, pubkey: cyril.pk }) }), "seal signature"],
    [forge({ broken: (seal) => ({ ...seal, sig: other.sig }) }), "seal signature"],
    [forge({ seal: (seal) => ({ ...seal, content: "junk" }) }), "seal content"],
    [forge({ sealed: { ...rumor, content: "changed" } }), "rumor"],
    [forge({ sealed: signEvent(nobleSecp, message, ana) }), "rumor"],
    [forge({ sealed: "text" }), "rumor"],
    [forge({ sealed: toRumor(message, cyril.pk) }), "author"],
    [forge({ sealed: toRumor({ ...message, tags: [["expiration", String(NOW)]] }, ana.pk) }), "expired"],
    [forge({ sealed: toRumor({ ...message, tags: [["expiration", "never"]] }, ana.pk) }), "rumor"],
    [forge({ seal: (seal) => ({ ...seal, tags: [["expiration", String(NOW - 1)]] }) }), "expired"],
  ];
  for (const [event, error] of cases) expect(open(event)).toEqual({ rumor: null, error } as never);
});

test("the expiry inside counts, the one outside only asks relays", () => {
  const expiring = { ...message, tags: [["expiration", String(NOW + 100)]] };
  const { wrap } = wrapRumor(nobleSecp, expiring, { author: ana, to: ben.pk, now: NOW });
  const outer = Number(wrap.tags.find(([name]) => name === "expiration")?.[1]);
  expect(outer).toBeWithin(NOW + 100, NOW + 100 + 2 * DAY);
  expect(open(wrap, ben, NOW + 99).error).toBeNull();
  expect(open(wrap, ben, NOW + 100).error).toBe("expired");
  const chat = wrapRumor(nobleSecp, message, { author: ana, to: ben.pk, now: NOW, relayExpiry: NOW + 100 }).wrap;
  expect(open(chat, ben, NOW + 1000 * DAY).error).toBeNull();
});

const send = (length: number) =>
  wrapRumor(nobleSecp, { ...message, content: "a".repeat(length) }, { author: ana, to: ben.pk, now: NOW });

test("refuses to build and to open what is too large", () => {
  expect(() => send(16_384)).toThrow("too large");
  expect(open(send(16_000).wrap).error).toBeNull();
  const large = toRumor({ ...message, content: "a".repeat(16_384) }, ana.pk);
  expect(open(forge({ sealed: large })).error).toBe("too large");
});

test("survives JSON and strict parsing", () => {
  const { wrap } = wrapRumor(nobleSecp, message, { author: ana, to: ben.pk, now: NOW });
  expect(parseEvent(JSON.parse(JSON.stringify(wrap)))).toEqual(wrap);
});

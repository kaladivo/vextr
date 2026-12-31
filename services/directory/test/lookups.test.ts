import { expect, test } from "bun:test";
import { randomBytes } from "@noble/hashes/utils.js";
import { DAY, HOUR, startOfDay, YEAR } from "@vextr/server-kit";
import { codeOf, forgeAttestation, newKey, phoneBatch, refusal } from "@vextr/server-kit/testing";
import type { NostrEvent } from "@vextr/service-client";
import { signEvent } from "@vextr/service-client/wire";
import { createDirectory, otherVerifierKey, verifierKey } from "./createDirectory";

const node = createDirectory();
const client = await node.directoryClient();
const key = newKey();
const batch = phoneBatch(2);
const attestation = forgeAttestation(verifierKey, key.pubkey, {});

test("the document offers one circle key, no verification and the relays of its operator", async () => {
  const other = createDirectory({
    DISCOVERY_RELAYS: "wss://inbox.test",
    OFFER_RELAYS: "wss://offers.test,wss://more.test",
  });
  const document = await (await other.directoryClient()).info();
  expect(document.relays).toEqual({
    discovery: ["wss://inbox.test"],
    offers: ["wss://offers.test", "wss://more.test"],
  });
  expect(document).toMatchObject({ attests: false, identifiers: [], sms_countries: [] });
  expect(document.accepts.map(({ domain }) => domain)).toEqual(["verify.test", "other.test"]);
  expect(Object.keys(document.oprf.keys)).toEqual(["tel/circle/1"]);
});

test("it neither verifies nor attests nor renews", async () => {
  const [phone, owner] = ["tel:+420601000000", newKey()];
  expect(await codeOf(client.verifyPhone(phone, key))).toBe("not_found");
  expect(await codeOf(client.verifyNostr(owner, key.pubkey))).toBe("not_found");
  expect(await codeOf(client.confirm("session", "000000", key.pubkey))).toBe("not_found");
  expect(await codeOf(client.renew(phone, attestation, key))).toBe("not_found");
});

test("only circles of phone numbers can be looked up", async () => {
  expect((await client.evaluate(batch, attestation, key)).evaluated).toHaveLength(2);
  const npubs = { ...batch, scheme: "nostr" as const };
  const { code, message } = await refusal(client.evaluate(npubs, attestation, key));
  expect([code, message]).toEqual(["invalid_request", "This server has no key for nostr"]);
  const npubOnly = forgeAttestation(verifierKey, key.pubkey, { scheme: "nostr" });
  expect(await codeOf(client.evaluate(batch, npubOnly, key))).toBe("invalid_attestation");
});

test("attestations of unknown verifiers, forged and expired ones are refused", async () => {
  const forge = (tags: Record<string, string>, secretKey = verifierKey) =>
    forgeAttestation(secretKey, key.pubkey, tags);
  const { tags } = attestation;
  const forged: NostrEvent[] = [
    forge({ domain: "stranger.test" }, randomBytes(32)),
    forge({ domain: "stranger.test" }),
    forge({ domain: "directory.test" }),
    forge({ domain: "other.test" }),
    forge({}, randomBytes(32)),
    forge({ expiration: String(node.now()) }),
    forge({ expiration: "never" }),
    forge({ expiration: String(node.now() + YEAR + 2 * HOUR) }),
    forge({ verified_at: String(node.now() + 2 * HOUR) }),
    forge({ verified_at: String(node.now() - 2 * YEAR) }),
    forge({ hash: "x" }),
    forge({ scheme: "mailto" }),
    { ...attestation, sig: "0".repeat(128) },
    {
      ...attestation,
      tags: tags.map(([n = "", v = ""]) => [n, n === "hash" ? "cd".repeat(32) : v]),
    },
    signEvent({ ...attestation, tags: [...tags, ["expiration", "9999999999"]] }, verifierKey),
    signEvent({ ...attestation, kind: 1 }, verifierKey),
  ];
  for (const event of forged)
    expect(await codeOf(client.evaluate(batch, event, key))).toBe("invalid_attestation");
  expect(await codeOf(client.evaluate(batch, attestation, newKey()))).toBe("unauthorized");
});

test("the newest verification of a number wins", async () => {
  const [former, next] = [newKey(), newKey()];
  const hash = "cd".repeat(32);
  const today = startOfDay(node.now());
  const attest = (pubkey: string, verifiedAt: number, domain = "verify.test") =>
    forgeAttestation(domain === "verify.test" ? verifierKey : otherVerifierKey, pubkey, {
      hash,
      domain,
      verified_at: String(verifiedAt),
    });
  const old = attest(former.pubkey, today - 3 * DAY);
  await client.evaluate(batch, old, former);
  await client.evaluate(batch, attest(next.pubkey, today), next);
  const { status, code } = await refusal(client.evaluate(batch, old, former));
  expect([status, code]).toEqual([403, "invalid_attestation"]);
  // Another verifier has its own numbers, so it cannot lock out anybody here.
  await client.evaluate(batch, attest(former.pubkey, today - DAY, "other.test"), former);
});

test("a former holder who used up the lookups is out from the first try of the next one", async () => {
  const other = createDirectory({ LOOKUP_QUOTA: "2" });
  const directory = await other.directoryClient();
  const [former, next] = [newKey(), newKey()];
  const attest = (pubkey: string, verifiedAt: number) =>
    forgeAttestation(verifierKey, pubkey, {
      hash: "cd".repeat(32),
      verified_at: String(verifiedAt),
    });
  const today = startOfDay(other.now());
  const old = attest(former.pubkey, today - DAY);
  await directory.evaluate(batch, old, former);
  const newer = attest(next.pubkey, today);
  expect(await codeOf(directory.evaluate(batch, newer, next))).toBe("quota_exceeded");
  expect(await codeOf(directory.evaluate(batch, old, former))).toBe("invalid_attestation");
});

test("neither disk nor logs ever hold a key, a hash or an IP", async () => {
  const other = createDirectory();
  const ip = "198.51.100.77";
  const hash = "ab".repeat(32);
  const event = forgeAttestation(verifierKey, key.pubkey, { hash });
  await (await other.directoryClient(ip)).evaluate(batch, event, key);
  await other.restart();
  expect(other.logs.join("")).toContain('"evaluate 200":1');
  for (const secret of [key.pubkey, hash, ip]) expect(other.written()).not.toContain(secret);
});

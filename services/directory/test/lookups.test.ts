import { expect, test } from "bun:test";
import { randomBytes } from "@noble/hashes/utils.js";
import { codeOf, forgeAttestation, newKey, phoneBatch, refusal } from "@vextr/server-kit/testing";
import type { NostrEvent } from "@vextr/service-client";
import { signEvent } from "@vextr/service-client/wire";
import { createDirectory, verifierKey } from "./createDirectory";

const node = createDirectory();
const client = await node.directoryClient();
const key = newKey();
const batch = phoneBatch(2, "circle");
const attestation = forgeAttestation(verifierKey, key.pubkey, {});

test("the document offers one circle key and no verification", async () => {
  const document = await client.info();
  expect(document).toMatchObject({ attests: false, identifiers: [], sms_countries: [] });
  expect(document.accepts.map(({ domain }) => domain)).toEqual(["verify.test", "other.test"]);
  expect(Object.keys(document.oprf.keys)).toEqual(["tel/circle/1"]);
});

test("it neither verifies nor attests nor renews", async () => {
  const [phone, owner] = ["tel:+420601000000", newKey()];
  expect(await codeOf(client.verifyPhone(phone, [key]))).toBe("not_found");
  expect(await codeOf(client.verifyNostr(owner, [key]))).toBe("not_found");
  expect(await codeOf(client.confirm("session", "000000", [key.pubkey]))).toBe("not_found");
  expect(await codeOf(client.renew(phone, attestation, key))).toBe("not_found");
});

test("only circles of phone numbers can be looked up", async () => {
  expect((await client.evaluate(batch, attestation, key)).results.circle?.evaluated).toHaveLength(2);
  const refused = [
    phoneBatch(1, "discovery"),
    { ...batch, purposes: ["circle" as const, "discovery" as const] },
    { ...batch, scheme: "nostr" as const },
  ];
  for (const body of refused) {
    const { code, message } = await refusal(client.evaluate(body, attestation, key));
    expect(code).toBe("invalid_request");
    expect(message).toStartWith("This server has no key for");
  }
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
  expect(await codeOf(client.evaluate(batch, attestation, newKey()))).toBe("invalid_challenge");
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

import { expect, test } from "bun:test";
import { DAY } from "@vextr/server-kit";
import { attestPhone, codeOf, newKey, newPhone, refusal } from "@vextr/server-kit/testing";
import { PASS_BYTES } from "../src/passes";
import { createVerifier } from "./createVerifier";

/** The first byte keeps it below every modulus. */
const blinded = (byte: number): string =>
  Buffer.alloc(PASS_BYTES, byte).fill(0, 0, 1).toString("base64");

async function start() {
  const node = createVerifier();
  const client = await node.directoryClient();
  const months = async () => Object.keys((await client.info()).pass_keys ?? {});
  const [phone, key] = [newPhone(), newKey()];
  const attestation = await attestPhone(client, phone, key);
  return { node, client, months, month: (await months())[0] ?? "", phone, key, attestation };
}

test("a number gets one pass a month, also after it was confirmed for another account", async () => {
  const { node, client, month, phone, key, attestation } = await start();
  const signed = await client.signPass(month, blinded(1), attestation, key);
  expect(Buffer.from(signed, "base64")).toHaveLength(PASS_BYTES);
  expect(await client.signPass(month, blinded(1), attestation, key)).toBe(signed);
  expect(await refusal(client.signPass(month, blinded(2), attestation, key))).toMatchObject({
    code: "quota_exceeded",
    retryAfter: expect.any(Number),
  });

  const other = newKey();
  const again = await attestPhone(client, phone, other);
  await node.restart();
  expect(await codeOf(client.signPass(month, blinded(2), again, other))).toBe("quota_exceeded");
  expect(await codeOf(client.signPass(month, blinded(1), attestation, key))).toBe("invalid_attestation");
});

test("wrong requests get no pass and do not use it up", async () => {
  const { client, month, key, attestation } = await start();
  const npub = newKey();
  const nostr = await client.verifyNostr(npub, npub.pubkey);
  expect(await codeOf(client.signPass(month, blinded(1), nostr, npub))).toBe("invalid_attestation");
  expect(await codeOf(client.signPass(month, blinded(1), attestation, newKey()))).toBe("unauthorized");
  expect(await codeOf(client.signPass("2020-01", blinded(1), attestation, key))).toBe("invalid_request");
  const tooHigh = Buffer.alloc(PASS_BYTES, 255).toString("base64");
  for (const wrong of ["", "AAAA", tooHigh])
    expect(await codeOf(client.signPass(month, wrong, attestation, key))).toBe("invalid_request");
  await client.signPass(month, blinded(1), attestation, key);
});

test("a month later there is a new key, and after three months nothing of the old one is left", async () => {
  const { node, client, months, month, phone, key, attestation } = await start();
  const signed = await client.signPass(month, blinded(1), attestation, key);
  for (const secret of [phone.slice(5), key.pubkey, signed, blinded(1)])
    expect(node.written()).not.toContain(secret);
  const before = (await client.info()).pass_keys;

  node.timeShift = 31 * DAY;
  const [first, second = ""] = await months();
  expect(first).toBe(month);
  expect((await client.info()).pass_keys).toMatchObject(before ?? {});
  await client.signPass(second, blinded(2), attestation, key);

  node.timeShift += 93 * DAY;
  expect(await months()).toHaveLength(1);
  expect(node.query("SELECT month FROM passes")).toEqual([]);
});

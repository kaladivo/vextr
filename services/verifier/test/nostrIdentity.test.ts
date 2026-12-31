import { expect, test } from "bun:test";
import { singleTag } from "@vextr/service-client/wire";
import { codeOf, errorOf, newKey, sendSigned } from "@vextr/server-kit/testing";
import { createVerifier } from "./createVerifier";

const node = createVerifier({ OTP_PROVIDER: "" });

test("an npub attests another key at once, without being attested itself", async () => {
  const directory = await node.directoryClient();
  const [owner, key] = [newKey(), newKey()];
  const attestation = await directory.verifyNostr(owner, key.pubkey);
  expect(singleTag(attestation, "p")).toBe(key.pubkey);
  expect(singleTag(attestation, "scheme")).toBe("nostr");
  expect(JSON.stringify(attestation)).not.toContain(owner.pubkey);
});

test("only the npub itself can name a key", async () => {
  const [owner, key] = [newKey(), newKey()];
  const verify = (named: unknown, signer = owner) =>
    sendSigned(node, "verify", { identifier: `nostr:${owner.pubkey}`, key: named }, signer);
  expect(await errorOf(await verify(key.pubkey, key))).toBe("unauthorized");
  expect(await errorOf(await verify(undefined))).toBe("invalid_request");
  expect((await verify(key.pubkey)).status).toBe(200);
});

test("an IP brings 20 new npubs per day, known ones are not held up", async () => {
  const [first, ...others] = Array.from({ length: 20 }, newKey);
  if (!first) throw new Error("no key");
  const directory = await node.directoryClient("192.0.2.7");
  for (const owner of [first, ...others]) await directory.verifyNostr(owner, newKey().pubkey);
  const late = newKey();
  expect(await codeOf(directory.verifyNostr(late, newKey().pubkey))).toBe("rate_limited");
  await directory.verifyNostr(first, newKey().pubkey);
  // It was refused as a whole, so it is still new.
  expect(await codeOf(directory.verifyNostr(late, newKey().pubkey))).toBe("rate_limited");
  await (await node.directoryClient("192.0.2.8")).verifyNostr(late, newKey().pubkey);
});

test("without an SMS provider phone numbers are not offered", async () => {
  const directory = await node.directoryClient();
  expect((await directory.info()).identifiers).toEqual(["nostr"]);
  expect(await codeOf(directory.verifyPhone("tel:+420601000000", newKey()))).toBe(
    "unsupported_identifier",
  );
});

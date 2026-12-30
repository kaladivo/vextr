import { expect, test } from "bun:test";
import { singleTag } from "@vextr/service-client/wire";
import type { Signer } from "@vextr/service-client";
import { codeOf, errorOf, newKey } from "@vextr/server-kit/testing";
import { createVerifier } from "./createVerifier";

const node = createVerifier({ OTP_PROVIDER: "" });

/** Sends one /verify where every signer adds its own extra tags. */
async function verify(npub: string, signers: { key: Signer; tags?: string[][] }[]) {
  const fetch = node.fetchFrom();
  const url = "https://verify.test/v1";
  const answer = await fetch(`${url}/challenge`, { method: "POST" });
  const { challenge } = (await answer.json()) as { challenge: string };
  const identifier = `nostr:${npub}`;
  const challenges = await Promise.all(
    signers.map(({ key, tags = [] }) =>
      key.signEvent({
        kind: 22299,
        created_at: node.now(),
        tags: [["challenge", challenge], ["i", identifier], ["domain", "verify.test"], ...tags],
        content: "",
      }),
    ),
  );
  return fetch(`${url}/verify`, {
    method: "POST",
    body: JSON.stringify({ identifier, challenges }),
  });
}

test("an npub attests other keys at once, without being attested itself", async () => {
  const directory = await node.directoryClient();
  const [owner, first, second] = [newKey(), newKey(), newKey()];
  const attestations = await directory.verifyNostr(owner, [first, second]);
  expect(attestations.map((event) => singleTag(event, "p"))).toEqual([first.pubkey, second.pubkey]);
  expect(attestations.every((event) => singleTag(event, "scheme") === "nostr")).toBe(true);
  expect(JSON.stringify(attestations)).not.toContain(owner.pubkey);
});

test("an npub that lists itself is attested", async () => {
  const directory = await node.directoryClient();
  const owner = newKey();
  const [attestation] = await directory.verifyNostr(owner, [owner]);
  expect(attestation && singleTag(attestation, "p")).toBe(owner.pubkey);
});

const names = (...keys: Signer[]) => keys.map(({ pubkey }) => ["p", pubkey]);

test("both the npub and every key have to agree", async () => {
  const [owner, key, stranger] = [newKey(), newKey(), newKey()];
  const refused = [
    [{ key }],
    [{ key: owner }, { key }],
    [{ key: owner, tags: names(key) }],
    [{ key: owner, tags: names(key, stranger) }, { key }],
    [{ key: owner, tags: names(key) }, { key }, { key: stranger }],
    [{ key, tags: names(key) }],
  ];
  for (const signers of refused)
    expect(await errorOf(await verify(owner.pubkey, signers))).toBe("invalid_challenge");
  const accepted = await verify(owner.pubkey, [{ key: owner, tags: names(key) }, { key }]);
  expect(accepted.status).toBe(200);
});

test("without an SMS provider phone numbers are not offered", async () => {
  const directory = await node.directoryClient();
  expect((await directory.info()).identifiers).toEqual(["nostr"]);
  expect(await codeOf(directory.verifyPhone("tel:+420601000000", [newKey()]))).toBe(
    "unsupported_identifier",
  );
});

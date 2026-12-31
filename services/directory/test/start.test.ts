import { expect, test } from "bun:test";
import { join } from "node:path";
import { hexToBytes } from "@noble/hashes/utils.js";
import { deriveIdentity, type Environment } from "@vextr/server-kit";
import { EXAMPLE_SEED, runExample } from "@vextr/server-kit/testing";
import type { DirectoryDocument } from "@vextr/service-client";
import { publicKeyOf } from "@vextr/service-client/wire";
import { createDirectory } from "./createDirectory";

const folder = join(import.meta.dir, "..");
const pubkey = "ab".repeat(32);

test("a directory lets a verifier bring 50 new numbers per day unless told otherwise", () => {
  expect(createDirectory().config.newNumbersPerDay).toBe(50);
});

test.each<[string, Environment]>([
  ["Set ACCEPTS", { ACCEPTS: "" }],
  ["ACCEPTS must be", { ACCEPTS: "other.example.com" }],
  ["ACCEPTS must be", { ACCEPTS: "other.example.com=npub1" }],
  ["ACCEPTS must be", { ACCEPTS: `a.example.com=${pubkey},a.example.com=${pubkey}` }],
  ["must not list DOMAIN", { ACCEPTS: `directory.test=${pubkey}` }],
  ["OFFER_RELAYS", { OFFER_RELAYS: "relay.example.com" }],
  ["NEW_NUMBERS_PER_DAY", { NEW_NUMBERS_PER_DAY: "0" }],
])("bad config is refused: %s", (message, env) => {
  expect(() => createDirectory(env)).toThrow(message);
});

test("the example config only lacks the verifier's key, and says so", async () => {
  const { child } = await runExample(folder);
  expect(await child.exited).toBe(1);
  expect(await new Response(child.stderr).text()).toBe(
    "Configuration error: ACCEPTS must be a comma list of domain=<64 hex pubkey>\n",
  );
});

test("the seed of its verifier is refused, or it would hold the discovery keys", async () => {
  const verifierPubkey = publicKeyOf(deriveIdentity(hexToBytes(EXAMPLE_SEED)));
  const { child } = await runExample(folder, { ACCEPTS: `verify.example.org=${verifierPubkey}` });
  expect(await child.exited).toBe(1);
  expect(await new Response(child.stderr).text()).toBe(
    "Configuration error: SEED_FILE holds the seed of a verifier in ACCEPTS, make a new one\n",
  );
});

test("starts alone with the example config", async () => {
  const accepts = [{ domain: "verify.example.org", pubkey }];
  const { origin } = await runExample(folder, { ACCEPTS: `verify.example.org=${pubkey}` });
  const answer = await fetch(`${await origin()}/.well-known/featherbook.json`);
  const document = (await answer.json()) as DirectoryDocument;
  expect(document).toMatchObject({ domain: "directory.example.org", attests: false, accepts });
});

import { expect, test } from "bun:test";
import { join } from "node:path";
import { runExample } from "@vextr/server-kit/testing";
import type { DirectoryDocument } from "@vextr/service-client";

const folder = join(import.meta.dir, "..");

test("the example config only lacks the token, and says so", async () => {
  const { child } = await runExample(folder);
  expect(await child.exited).toBe(1);
  expect(await new Response(child.stderr).text()).toBe(
    "Configuration error: PRELUDE_API_TOKEN is required\n",
  );
});

test("starts alone with the example config", async () => {
  const { origin } = await runExample(folder, { PRELUDE_API_TOKEN: "sk_test" });
  const answer = await fetch(`${await origin()}/.well-known/featherbook.json`);
  const document = (await answer.json()) as DirectoryDocument;
  expect(document).toMatchObject({
    domain: "verify.example.org",
    attests: true,
    identifiers: ["tel", "nostr"],
    accepts: [{ domain: "verify.example.org", pubkey: document.pubkey }],
  });
});

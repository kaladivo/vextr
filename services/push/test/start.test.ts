import { expect, test } from "bun:test";
import { join } from "node:path";
import { runExample } from "@vextr/server-kit/testing";

const folder = join(import.meta.dir, "..");

test.each(["", "nostr.example.org", "https://nostr.example.org"])(
  "the relay %p ends the process with one clear line",
  async (RELAY) => {
    const { child } = await runExample(folder, { RELAY });
    expect(await child.exited).toBe(1);
    expect(await new Response(child.stderr).text()).toStartWith("Configuration error: RELAY ");
  },
);

test("starts alone with the example config, also while its relay is away, and stops", async () => {
  const { child, origin } = await runExample(folder, { RELAY: "wss://relay.invalid" });
  const answer = await fetch(`${await origin()}/v1/vapid`);
  expect(await answer.json()).toEqual({ public_key: expect.stringMatching(/^B[\w-]{86}$/) });
  child.kill("SIGTERM");
  expect(await child.exited).toBe(0);
});

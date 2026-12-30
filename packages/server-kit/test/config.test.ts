import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readLookupConfig, type Environment } from "../src/config";

const directory = mkdtempSync(join(tmpdir(), "vextr-config-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));
const file = (name: string, text: string): string => {
  writeFileSync(join(directory, name), text);
  return join(directory, name);
};
const base: Environment = {
  DOMAIN: "verify.example.com",
  STATE_DIRECTORY: directory,
  SEED_FILE: file("seed", "ab".repeat(32)),
};

test("defaults follow the spec", () => {
  expect(readLookupConfig(base)).toMatchObject({
    hostname: "127.0.0.1",
    port: 3000,
    requestsPerMinute: 60,
    lookupQuota: 1000,
    lookupsPerWeek: 250,
    concurrentBatches: 2,
  });
});

test.each<[string, Environment]>([
  ["DOMAIN is required", { DOMAIN: "" }],
  ["lowercase domain", { DOMAIN: "https://verify.example.com" }],
  ["STATE_DIRECTORY", { STATE_DIRECTORY: undefined }],
  ["Cannot read SEED_FILE", { SEED_FILE: "/nowhere" }],
  ["64 hex", { SEED_FILE: file("short", "abcd") }],
  ["PORT", { PORT: "-1" }],
  ["LOOKUP_QUOTA", { LOOKUP_QUOTA: "many" }],
  ["OFFER_RELAYS", { OFFER_RELAYS: "relay.example.com" }],
])("bad config is refused: %s", (message, env) => {
  expect(() => readLookupConfig({ ...base, ...env })).toThrow(message);
});

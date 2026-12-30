import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, type Environment } from "../src/config";

const directory = mkdtempSync(join(tmpdir(), "vextr-config-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));
const file = (name: string, text: string): string => {
  writeFileSync(join(directory, name), text);
  return join(directory, name);
};
const base: Environment = {
  STATE_DIRECTORY: directory,
  SEED_FILE: file("seed", "ab".repeat(32)),
  DIRECTORY_DOMAIN: "verify.example.com",
  ATTESTS: "true",
};

test("defaults follow the spec", () => {
  const config = loadConfig({ ...base, OTP_PROVIDER: "fake" });
  expect(config).toMatchObject({ hostname: "127.0.0.1", port: 3000, requestsPerMinute: 60 });
  expect(config.directory).toMatchObject({
    lookupQuota: 1000,
    lookupsPerWeek: 250,
    concurrentBatches: 2,
  });
  expect(config.directory?.sms).toMatchObject({
    countries: ["+420", "+421"],
    perNumberHour: 3,
    perNumberDay: 5,
    perIpHour: 5,
    perIpDay: 10,
    perDay: 40,
  });
  expect(config.media).toBeUndefined();
});

test.each<[string, Environment]>([
  ["DIRECTORY_DOMAIN", { DIRECTORY_DOMAIN: "" }],
  ["must differ", { MEDIA_DOMAIN: "verify.example.com" }],
  ["lowercase domain", { DIRECTORY_DOMAIN: "https://verify.example.com" }],
  ["STATE_DIRECTORY", { STATE_DIRECTORY: undefined }],
  ["Cannot read SEED_FILE", { SEED_FILE: "/nowhere" }],
  ["64 hex", { SEED_FILE: file("short", "abcd") }],
  ["ATTESTS must be", { ATTESTS: "yes" }],
  ["nobody can use", { ATTESTS: "false" }],
  ["ACCEPTS must be", { ACCEPTS: "other.example.com" }],
  ["ACCEPTS must be", { ACCEPTS: "other.example.com=npub1" }],
  ["ATTESTS=true implies", { ACCEPTS: `verify.example.com=${"ab".repeat(32)}` }],
  ["OTP_PROVIDER", { OTP_PROVIDER: "twilio" }],
  ["PRELUDE_API_TOKEN", { OTP_PROVIDER: "prelude" }],
  ["NODE_ENV=production", { OTP_PROVIDER: "fake", NODE_ENV: "production" }],
  ["SMS_COUNTRIES", { OTP_PROVIDER: "fake", SMS_COUNTRIES: "420" }],
  ["SMS_PER_DAY", { OTP_PROVIDER: "fake", SMS_PER_DAY: "many" }],
  ["PORT", { PORT: "-1" }],
  ["OFFER_RELAYS", { OFFER_RELAYS: "relay.example.com" }],
  ["MEDIA_MAX_BLOB_BYTES", { MEDIA_DOMAIN: "m.example.com", MEDIA_MAX_TOTAL_BYTES: "10" }],
])("bad config is refused: %s", (message, env) => {
  expect(() => loadConfig({ ...base, ...env })).toThrow(message);
});

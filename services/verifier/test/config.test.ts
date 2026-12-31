import { expect, test } from "bun:test";
import type { Environment } from "@vextr/server-kit";
import { createVerifier } from "./createVerifier";

test("the default limits follow the spec", () => {
  expect(createVerifier().config.sms).toMatchObject({
    countries: [],
    perNumberHour: 3,
    perNumberDay: 5,
    perIpHour: 5,
    perIpDay: 10,
    perCountryDay: 20,
    perDay: 40,
  });
});

test("a verifier for some countries can spend its day on one of them", () => {
  expect(createVerifier({ SMS_COUNTRIES: "+420, +421" }).config.sms).toMatchObject({
    countries: ["+420", "+421"],
    perCountryDay: 40,
  });
});

test.each<[string, Environment]>([
  ["OTP_PROVIDER", { OTP_PROVIDER: "twilio" }],
  ["PRELUDE_API_TOKEN", { OTP_PROVIDER: "prelude" }],
  ["OTP_PROVIDER=prelude", { OTP_PROVIDER: "", PRELUDE_API_TOKEN: "sk_test" }],
  ["NODE_ENV=production", { NODE_ENV: "production" }],
  ["OTP_PROVIDER=fake is only for", { DOMAIN: "verify.example.org" }],
  ["OTP_PROVIDER=fake is only for", { DOMAIN: "localhost.example.org" }],
  ["OTP_PROVIDER=fake is only for", { DOMAIN: "10.example.org" }],
  ["OTP_PROVIDER=fake is only for", { DOMAIN: "203.0.113.7" }],
  ["OTP_PROVIDER=fake is only for", { DOMAIN: "172.32.0.1" }],
  ["SMS_COUNTRIES holds 420", { SMS_COUNTRIES: "+421,420" }],
  ["SMS_COUNTRIES holds +881", { SMS_COUNTRIES: "+881" }],
  ["NPUBS_PER_IP_DAY", { NPUBS_PER_IP_DAY: "0" }],
  ["SMS_PER_DAY", { SMS_PER_DAY: "many" }],
])("bad config is refused: %s", (message, env) => {
  expect(() => createVerifier(env)).toThrow(message);
});

test.each(["localhost", "verifier.test", "127.0.0.1", "10.0.0.5", "172.20.10.2", "192.168.1.20", "100.101.102.103"])(
  "the fake code is there for a server at %s",
  (DOMAIN) => {
    expect(createVerifier({ DOMAIN }).config.sms?.provider.type).toBe("fake");
  },
);

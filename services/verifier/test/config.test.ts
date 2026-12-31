import { expect, test } from "bun:test";
import type { Environment } from "@vextr/server-kit";
import { createVerifier } from "./createVerifier";

test("the default limits follow the spec", () => {
  expect(createVerifier().config.sms).toMatchObject({
    countries: ["+420", "+421"],
    perNumberHour: 3,
    perNumberDay: 5,
    perIpHour: 5,
    perIpDay: 10,
    perDay: 40,
  });
});

test.each<[string, Environment]>([
  ["OTP_PROVIDER", { OTP_PROVIDER: "twilio" }],
  ["PRELUDE_API_TOKEN", { OTP_PROVIDER: "prelude" }],
  ["OTP_PROVIDER=prelude", { OTP_PROVIDER: "", PRELUDE_API_TOKEN: "sk_test" }],
  ["NODE_ENV=production", { NODE_ENV: "production" }],
  ["SMS_COUNTRIES can only hold +420, +421", { SMS_COUNTRIES: "+420,+49" }],
  ["NPUBS_PER_IP_DAY", { NPUBS_PER_IP_DAY: "0" }],
  ["SMS_PER_DAY", { SMS_PER_DAY: "many" }],
])("bad config is refused: %s", (message, env) => {
  expect(() => createVerifier(env)).toThrow(message);
});

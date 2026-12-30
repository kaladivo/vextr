import {
  ConfigError,
  integer,
  list,
  readLookupConfig,
  required,
  type Environment,
  type LookupConfig,
} from "@vextr/server-kit";

export interface SmsConfig {
  provider: { type: "fake" } | { type: "prelude"; token: string; baseUrl: string };
  countries: string[];
  perNumberHour: number;
  perNumberDay: number;
  perIpHour: number;
  perIpDay: number;
  perDay: number;
}

export interface VerifierConfig extends LookupConfig {
  /** Without it phone numbers cannot be verified, only nostr identifiers. */
  sms: SmsConfig | undefined;
}

const COUNTRY = /^\+[1-9]\d{0,2}$/;

export const loadConfig = (env: Environment): VerifierConfig => ({
  ...readLookupConfig(env),
  sms: smsConfig(env),
});

function smsConfig(env: Environment): SmsConfig | undefined {
  if (!env.OTP_PROVIDER) {
    if (env.PRELUDE_API_TOKEN)
      throw new ConfigError("PRELUDE_API_TOKEN needs OTP_PROVIDER=prelude");
    return undefined;
  }
  const countries = list(env, "SMS_COUNTRIES", "+420,+421");
  const invalid = countries.find((country) => !COUNTRY.test(country));
  if (invalid !== undefined || countries.length === 0)
    throw new ConfigError("SMS_COUNTRIES must be calling codes such as +420,+421");
  return {
    provider: smsProvider(env),
    countries,
    perNumberHour: integer(env, "SMS_PER_NUMBER_HOUR", 3),
    perNumberDay: integer(env, "SMS_PER_NUMBER_DAY", 5),
    perIpHour: integer(env, "SMS_PER_IP_HOUR", 5),
    perIpDay: integer(env, "SMS_PER_IP_DAY", 10),
    perDay: integer(env, "SMS_PER_DAY", 40),
  };
}

function smsProvider(env: Environment): SmsConfig["provider"] {
  switch (env.OTP_PROVIDER) {
    case "prelude":
      return {
        type: "prelude",
        token: required(env, "PRELUDE_API_TOKEN"),
        baseUrl: "https://api.prelude.dev",
      };
    case "fake":
      if (env.NODE_ENV === "production")
        throw new ConfigError("OTP_PROVIDER=fake is not allowed with NODE_ENV=production");
      return { type: "fake" };
    default:
      throw new ConfigError("OTP_PROVIDER must be prelude or fake");
  }
}

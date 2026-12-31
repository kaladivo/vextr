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
  /** npubs that one IP may verify for the first time in 24 hours. Each comes with its own lookups. */
  npubsPerIpDay: number;
}

/**
 * Digits after the calling code. Without the exact format, +420 0601... could reach the same phone as
 * +420 601... and get its own limits and its own attestation. So a new country needs an entry here.
 */
export const NATIONAL_NUMBERS: Record<string, RegExp> = {
  "+420": /^[1-9]\d{8}$/,
  "+421": /^[1-9]\d{8}$/,
};

export const loadConfig = (env: Environment): VerifierConfig => ({
  ...readLookupConfig(env),
  sms: smsConfig(env),
  npubsPerIpDay: integer(env, "NPUBS_PER_IP_DAY", 20),
});

function smsConfig(env: Environment): SmsConfig | undefined {
  if (!env.OTP_PROVIDER) {
    if (env.PRELUDE_API_TOKEN)
      throw new ConfigError("PRELUDE_API_TOKEN needs OTP_PROVIDER=prelude");
    return undefined;
  }
  const countries = list(env, "SMS_COUNTRIES", "+420,+421");
  if (countries.length === 0 || countries.some((country) => !(country in NATIONAL_NUMBERS)))
    throw new ConfigError(
      `SMS_COUNTRIES can only hold ${Object.keys(NATIONAL_NUMBERS).join(", ")}, see NATIONAL_NUMBERS`,
    );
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

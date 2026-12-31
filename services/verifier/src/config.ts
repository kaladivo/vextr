import { BlockList } from "node:net";
import {
  ConfigError,
  integer,
  list,
  readLookupConfig,
  required,
  type Environment,
  type LookupConfig,
} from "@vextr/server-kit";
import { countries as allCountries } from "@vextr/phone-numbers";

export interface SmsConfig {
  provider: { type: "fake" } | { type: "prelude"; token: string; baseUrl: string };
  /** Calling codes. Empty means all countries. */
  countries: string[];
  perNumberHour: number;
  perNumberDay: number;
  perIpHour: number;
  perIpDay: number;
  /** Who gets paid for messages to expensive numbers cannot use up the whole day. */
  perCountryDay: number;
  perDay: number;
}

export interface VerifierConfig extends LookupConfig {
  /** Without it phone numbers cannot be verified, only nostr identifiers. */
  sms: SmsConfig | undefined;
  /** npubs that one IP may verify for the first time in 24 hours. Each comes with its own lookups. */
  npubsPerIpDay: number;
}

const LOCAL_NAME = /^(.+\.)?(localhost|test)$/;
/** Addresses of this machine, of home networks and of VPNs. */
const localNetworks = new BlockList();
localNetworks.addSubnet("127.0.0.0", 8);
localNetworks.addSubnet("10.0.0.0", 8);
localNetworks.addSubnet("172.16.0.0", 12);
localNetworks.addSubnet("192.168.0.0", 16);
localNetworks.addSubnet("100.64.0.0", 10);

const isLocal = (domain: string) => LOCAL_NAME.test(domain) || localNetworks.check(domain);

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
  const countries = list(env, "SMS_COUNTRIES");
  const unknown = countries.find((code) => !allCountries.some(({ callingCode }) => callingCode === code));
  if (unknown) throw new ConfigError(`SMS_COUNTRIES holds ${unknown}, which is no calling code`);
  const perDay = integer(env, "SMS_PER_DAY", 40);
  return {
    provider: smsProvider(env),
    countries,
    perNumberHour: integer(env, "SMS_PER_NUMBER_HOUR", 3),
    perNumberDay: integer(env, "SMS_PER_NUMBER_DAY", 5),
    perIpHour: integer(env, "SMS_PER_IP_HOUR", 5),
    perIpDay: integer(env, "SMS_PER_IP_DAY", 10),
    perCountryDay: integer(env, "SMS_PER_COUNTRY_DAY", countries.length > 0 ? perDay : Math.ceil(perDay / 2)),
    perDay,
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
      if (!isLocal(env.DOMAIN ?? ""))
        throw new ConfigError("OTP_PROVIDER=fake is only for a DOMAIN such as localhost or a private IP address");
      return { type: "fake" };
    default:
      throw new ConfigError("OTP_PROVIDER must be prelude or fake");
  }
}

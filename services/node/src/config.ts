import { readFileSync } from "node:fs";
import { hexToBytes } from "@noble/hashes/utils.js";
import { DAY } from "./clock";
import { isHexKey } from "./shared/nostrEvent";
import type { RecommendedRelays } from "./shared/protocol";

export interface SmsConfig {
  provider: { type: "fake" } | { type: "prelude"; token: string; baseUrl: string };
  countries: string[];
  perNumberHour: number;
  perNumberDay: number;
  perIpHour: number;
  perIpDay: number;
  perDay: number;
}

export interface DirectoryConfig {
  domain: string;
  attests: boolean;
  /** Domain to pubkey of the attesters whose attestations grant lookups. */
  accepts: Map<string, string>;
  relays: RecommendedRelays;
  /** Without it phone numbers cannot be verified, only nostr identifiers. */
  sms: SmsConfig | undefined;
  lookupQuota: number;
  lookupsPerWeek: number;
  concurrentBatches: number;
}

export interface MediaConfig {
  domain: string;
  maxBlobBytes: number;
  maxTotalBytes: number;
  minFreeBytes: number;
  lifetime: number;
  uploadsPerHour: number;
  bytesPerDay: number;
}

export interface Config {
  hostname: string;
  port: number;
  stateDirectory: string;
  seed: Uint8Array;
  requestsPerMinute: number;
  directory: DirectoryConfig | undefined;
  media: MediaConfig | undefined;
}

export type Environment = Record<string, string | undefined>;

export class ConfigError extends Error {}

const DOMAIN = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;
const COUNTRY = /^\+[1-9]\d{0,2}$/;

export function loadConfig(env: Environment): Config {
  const directoryDomain = domain(env, "DIRECTORY_DOMAIN");
  const mediaDomain = domain(env, "MEDIA_DOMAIN");
  if (!directoryDomain && !mediaDomain)
    throw new ConfigError("Set DIRECTORY_DOMAIN, MEDIA_DOMAIN or both");
  if (directoryDomain === mediaDomain)
    throw new ConfigError("DIRECTORY_DOMAIN and MEDIA_DOMAIN must differ");

  return {
    hostname: env.HOST || "127.0.0.1",
    port: integer(env, "PORT", 3000, 0),
    stateDirectory: required(env, "STATE_DIRECTORY"),
    seed: readSeed(required(env, "SEED_FILE")),
    requestsPerMinute: integer(env, "REQUESTS_PER_MINUTE", 60),
    directory: directoryDomain ? directoryConfig(env, directoryDomain) : undefined,
    media: mediaDomain ? mediaConfig(env, mediaDomain) : undefined,
  };
}

function directoryConfig(env: Environment, ownDomain: string): DirectoryConfig {
  const attests = boolean(env, "ATTESTS");
  const accepts = acceptedAttesters(env);
  if (accepts.has(ownDomain))
    throw new ConfigError("ACCEPTS must not list DIRECTORY_DOMAIN, ATTESTS=true implies it");
  if (!attests && accepts.size === 0)
    throw new ConfigError("Set ATTESTS=true or ACCEPTS, otherwise nobody can use this directory");
  return {
    domain: ownDomain,
    attests,
    accepts,
    relays: {
      discovery: relays(env, "DISCOVERY_RELAYS"),
      offers: relays(env, "OFFER_RELAYS"),
    },
    sms: attests ? smsConfig(env) : undefined,
    lookupQuota: integer(env, "LOOKUP_QUOTA", 1000),
    lookupsPerWeek: integer(env, "LOOKUPS_PER_WEEK", 250),
    concurrentBatches: integer(env, "CONCURRENT_BATCHES", 2),
  };
}

function smsConfig(env: Environment): SmsConfig | undefined {
  if (!env.OTP_PROVIDER) return undefined;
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

function mediaConfig(env: Environment, mediaDomain: string): MediaConfig {
  const config = {
    domain: mediaDomain,
    maxBlobBytes: integer(env, "MEDIA_MAX_BLOB_BYTES", 5_000_000),
    maxTotalBytes: integer(env, "MEDIA_MAX_TOTAL_BYTES", 4_000_000_000),
    minFreeBytes: integer(env, "MEDIA_MIN_FREE_BYTES", 200_000_000, 0),
    lifetime: integer(env, "MEDIA_LIFETIME_DAYS", 90) * DAY,
    uploadsPerHour: integer(env, "UPLOADS_PER_HOUR", 60),
    bytesPerDay: integer(env, "UPLOAD_BYTES_PER_DAY", 200_000_000),
  };
  if (config.maxBlobBytes > config.maxTotalBytes)
    throw new ConfigError("MEDIA_MAX_BLOB_BYTES must not exceed MEDIA_MAX_TOTAL_BYTES");
  return config;
}

function readSeed(path: string): Uint8Array {
  let text: string;
  try {
    text = readFileSync(path, "utf8").trim();
  } catch {
    throw new ConfigError(`Cannot read SEED_FILE ${path}`);
  }
  if (!/^[0-9a-f]{64}$/i.test(text))
    throw new ConfigError("SEED_FILE must hold 32 bytes as 64 hex characters");
  return hexToBytes(text);
}

function acceptedAttesters(env: Environment): Map<string, string> {
  const accepts = new Map<string, string>();
  for (const entry of list(env, "ACCEPTS")) {
    const [attester = "", pubkey, ...rest] = entry.split("=");
    if (!DOMAIN.test(attester) || !isHexKey(pubkey) || rest.length > 0 || accepts.has(attester))
      throw new ConfigError("ACCEPTS must be a comma list of domain=<64 hex pubkey>");
    accepts.set(attester, pubkey);
  }
  return accepts;
}

function relays(env: Environment, name: string): string[] {
  const urls = list(env, name);
  if (urls.some((url) => !/^wss?:\/\/\S+$/.test(url)))
    throw new ConfigError(`${name} must be a comma list of wss:// URLs`);
  return urls;
}

function required(env: Environment, name: string): string {
  const value = env[name];
  if (!value) throw new ConfigError(`${name} is required`);
  return value;
}

function domain(env: Environment, name: string): string | undefined {
  const value = env[name];
  if (!value) return undefined;
  if (!DOMAIN.test(value))
    throw new ConfigError(`${name} must be a lowercase domain without scheme, port or path`);
  return value;
}

function integer(env: Environment, name: string, fallback: number, min = 1): number {
  const text = env[name];
  if (!text) return fallback;
  const value = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < min)
    throw new ConfigError(`${name} must be a whole number of at least ${min}`);
  return value;
}

function boolean(env: Environment, name: string): boolean {
  const value = env[name] || "false";
  if (value !== "true" && value !== "false") throw new ConfigError(`${name} must be true or false`);
  return value === "true";
}

const list = (env: Environment, name: string, fallback = ""): string[] =>
  (env[name] || fallback)
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");

import { readFileSync } from "node:fs";
import { hexToBytes } from "@noble/hashes/utils.js";

/** What every service needs. */
export interface ServerConfig {
  domain: string;
  hostname: string;
  port: number;
  stateDirectory: string;
  seed: Uint8Array;
  requestsPerMinute: number;
}

/** What every service that answers blind lookups needs. */
export interface LookupConfig extends ServerConfig {
  /** One is for the person's own number. */
  lookupQuota: number;
  lookupsPerWeek: number;
  concurrentBatches: number;
}

export type Environment = Record<string, string | undefined>;

export class ConfigError extends Error {}

const DOMAIN = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;

export const isDomain = (text: string): boolean => DOMAIN.test(text);

export function readServerConfig(env: Environment): ServerConfig {
  const domain = required(env, "DOMAIN");
  if (!isDomain(domain))
    throw new ConfigError("DOMAIN must be a lowercase domain without scheme, port or path");
  return {
    domain,
    hostname: env.HOST || "127.0.0.1",
    port: integer(env, "PORT", 3000, 0),
    stateDirectory: required(env, "STATE_DIRECTORY"),
    seed: readSeed(required(env, "SEED_FILE")),
    requestsPerMinute: integer(env, "REQUESTS_PER_MINUTE", 60),
  };
}

export const readLookupConfig = (env: Environment): LookupConfig => ({
  ...readServerConfig(env),
  lookupQuota: integer(env, "LOOKUP_QUOTA", 1001),
  lookupsPerWeek: integer(env, "LOOKUPS_PER_WEEK", 250),
  concurrentBatches: integer(env, "CONCURRENT_BATCHES", 2),
});

export function required(env: Environment, name: string): string {
  const value = env[name];
  if (!value) throw new ConfigError(`${name} is required`);
  return value;
}

export function integer(env: Environment, name: string, fallback: number, min = 1): number {
  const text = env[name];
  if (!text) return fallback;
  const value = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < min)
    throw new ConfigError(`${name} must be a whole number of at least ${min}`);
  return value;
}

export const list = (env: Environment, name: string, fallback = ""): string[] =>
  (env[name] || fallback)
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");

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

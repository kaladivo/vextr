import {
  ConfigError,
  deriveIdentity,
  integer,
  isDomain,
  list,
  readLookupConfig,
  type Environment,
  type LookupConfig,
} from "@vextr/server-kit";
import { isHexKey, publicKeyOf, type RecommendedRelays } from "@vextr/service-client/wire";

export interface DirectoryConfig extends LookupConfig {
  /** Domain to pubkey of the verifiers whose attestations allow lookups here. */
  accepts: Map<string, string>;
  /** Phone numbers never seen before that each of them may vouch for in 24 hours. */
  newNumbersPerDay: number;
  /** Shown to somebody who adds this directory by hand. */
  relays: RecommendedRelays;
}

export function loadConfig(env: Environment): DirectoryConfig {
  const config = {
    ...readLookupConfig(env),
    accepts: acceptedVerifiers(env),
    newNumbersPerDay: integer(env, "NEW_NUMBERS_PER_DAY", 50),
    relays: { discovery: relays(env, "DISCOVERY_RELAYS"), offers: relays(env, "OFFER_RELAYS") },
  };
  if (config.accepts.size === 0)
    throw new ConfigError("Set ACCEPTS to at least one verifier, otherwise nobody can look up");
  if (config.accepts.has(config.domain))
    throw new ConfigError("ACCEPTS must not list DOMAIN, a directory does not verify anybody");
  if ([...config.accepts.values()].includes(publicKeyOf(deriveIdentity(config.seed))))
    throw new ConfigError("SEED_FILE holds the seed of a verifier in ACCEPTS, make a new one");
  return config;
}

function acceptedVerifiers(env: Environment): Map<string, string> {
  const accepts = new Map<string, string>();
  for (const entry of list(env, "ACCEPTS")) {
    const [verifier = "", pubkey, ...rest] = entry.split("=");
    if (!isDomain(verifier) || !isHexKey(pubkey) || rest.length > 0 || accepts.has(verifier))
      throw new ConfigError("ACCEPTS must be a comma list of domain=<64 hex pubkey>");
    accepts.set(verifier, pubkey);
  }
  return accepts;
}

function relays(env: Environment, name: string): string[] {
  const urls = list(env, name);
  if (urls.some((url) => !/^wss?:\/\/\S+$/.test(url)))
    throw new ConfigError(`${name} must be a comma list of wss:// URLs`);
  return urls;
}

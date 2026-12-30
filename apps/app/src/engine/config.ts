import { allowLocalServers, DEFAULT_ROLES, type Hex, type RelayRoles } from "@vextr/core";

/** A directory with its pinned keys. One without discovery keys cannot confirm phone numbers. */
export type DirectoryConfig = {
  readonly domain: string;
  /** Only when it is not `https://` and the domain. */
  readonly baseUrl?: string;
  readonly pubkey: Hex;
  readonly oprfKeys: Readonly<Record<string, string>>;
  /** Attesters whose confirmation counts here. Its own always does. */
  readonly accepts?: readonly string[];
};

export type Config = {
  readonly directories: readonly DirectoryConfig[];
  /** Until the directories recommend others. */
  readonly roles: RelayRoles;
  readonly syncRelays: readonly string[];
  readonly photoServers: readonly string[];
  readonly priceSources: readonly string[];
  /** Where names, follow lists and signer apps are met. */
  readonly nostrRelays: readonly string[];
  /** For links that work without the app. */
  readonly webApp: string;
  /** Relays take five events a second. A test may go faster with its own. */
  readonly eventInterval?: number;
  readonly isTest?: boolean;
};

const DEFAULTS: Config = {
  directories: [
    {
      domain: "verify.vextr.roguedave.codes",
      pubkey: "0b7147c91b06a93051538e59cd64557f79716c26244418033fbb8d0e16d25141",
      oprfKeys: {
        "tel/circle/1": "jJfvrP5Re/deWatsD2WvgAwQuyFNuSfOy5GUMNzr7wQ=",
        "tel/discovery/1": "zohhgeAwd7jVaiwTC1htaZeOo8YYGq5GJ/qa3NJb0EM=",
        "nostr/discovery/1": "wijcAs24kuMwIu+PhJh3UfCGVRrowPsfZMaO9XGkvQM=",
      },
    },
    {
      domain: "verify2.vextr.roguedave.codes",
      pubkey: "86085f2233f2e7bff78664ee2b0c5b5e34d5010baac1c84ac1b787cd887b2ac7",
      oprfKeys: { "tel/circle/1": "djotcjoDktlBlVkOSQLSa+49bXLTrxyBkIuOazVLOjc=" },
      accepts: ["verify.vextr.roguedave.codes"],
    },
  ],
  roles: DEFAULT_ROLES,
  syncRelays: ["wss://evolu.eu.freedomrelay.dev", "wss://evolu.linky.fit"],
  photoServers: ["https://media.vextr.roguedave.codes", "https://nostr.download"],
  priceSources: ["https://api.coinbase.com", "https://api.yadio.io", "https://blockchain.info"],
  nostrRelays: DEFAULT_ROLES.market,
  webApp: "https://vextr.roguedave.codes",
};

/** `EXPO_PUBLIC_VEXTR` replaces parts of the defaults for development, as JSON. Expo puts it into the bundle. */
export function readConfig(json = process.env.EXPO_PUBLIC_VEXTR): Config {
  if (!json) return DEFAULTS;
  const changes = JSON.parse(json) as Partial<Config>;
  if (changes.isTest) allowLocalServers();
  return { ...DEFAULTS, ...changes };
}

export const attests = ({ oprfKeys }: DirectoryConfig) => "tel/discovery/1" in oprfKeys || "nostr/discovery/1" in oprfKeys;

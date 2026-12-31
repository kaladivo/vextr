import { allowLocalServers, DEFAULT_ROLES, type Hex, type RelayRoles } from "@vextr/core";

/** The verifier or a directory, with its pinned keys. */
export type DirectoryConfig = {
  readonly domain: string;
  /** Only when it is not `https://` and the domain. */
  readonly baseUrl?: string;
  readonly pubkey: Hex;
  readonly oprfKeys: Readonly<Record<string, string>>;
  /** The relays it named when the user added it by hand. */
  readonly relays?: RelayRoles;
};

export type Config = {
  /** Confirms numbers and npubs and says who uses Vextr. */
  readonly verifier: DirectoryConfig;
  /** Each holds a part of the secret of every contact circle. */
  readonly directories: readonly DirectoryConfig[];
  /** Pinned like the keys, so that no server can move people to relays of its choice. */
  readonly roles: RelayRoles;
  readonly syncRelays: readonly string[];
  readonly photoServers: readonly string[];
  /** Wakes phones. Not pinned, because it gets only what it needs and sends nothing that the app trusts. */
  readonly pushService: { readonly domain: string; readonly baseUrl?: string };
  /** New addresses by old ones. Offers, messages and settings keep the address that a photo server had then. */
  readonly movedPhotoServers: Readonly<Record<string, string>>;
  readonly priceSources: readonly string[];
  /**
   * Contact lists and names of nostr. Not in `roles`, or a relay could tie my npub to my circles. The first one is asked
   * for names first, so take one that does not send old versions of a profile.
   */
  readonly profileRelays: readonly string[];
  /** Where signer apps are met. Not in `roles` either. One of them has to keep answers while this app sleeps. */
  readonly signerRelays: readonly string[];
  /** Where Linky keeps private contact lists. They are in `roles`, so they are asked about my npub only when the user wants it. */
  readonly linkyRelays: readonly string[];
  /** For links that work without the app. */
  readonly webApp: string;
  /** Relays take five events a second. A test may go faster with its own. */
  readonly eventInterval?: number;
  /** Milliseconds over which a new circle goes out to my friends. A test does not wait. */
  readonly circleSpread?: number;
  /** Seconds before a report goes out. A test does not wait. */
  readonly reportDelay?: number;
  /** After so many discovery events only those of my contacts are asked for. A test takes fewer. */
  readonly maxDiscoveries?: number;
  /** Milliseconds for a browser extension to answer. A test waits less. */
  readonly extensionTimeout?: number;
  /** Servers of this machine need no encryption. */
  readonly isTest?: boolean;
  /** With `isTest`, the same for a computer in the same network, so that a phone can use its servers. */
  readonly localHost?: string;
};

const DEFAULTS: Config = {
  verifier: {
    domain: "verify.vextr.app",
    pubkey: "22565c7033b16b914a09bb8880de2c4ab00da242acd9eb2eef91b5d49864f771",
    oprfKeys: {
      "tel/discovery/1": "fkmQcPTbS2bgszl2wI7FrWFncFqKHu8V30L6ddA0fj8=",
      "nostr/discovery/1": "SCEmu6/bnEJmkpBN1QPWoDwCysT1yj5SjXsg6pm57SM=",
    },
  },
  directories: [
    {
      domain: "directory1.vextr.app",
      pubkey: "99e733e0a39c556a97aa38c07f75dcb11a275755a7273d31328253c468ba9bab",
      oprfKeys: { "tel/circle/1": "Fje17Omtv282gdboUae66gcAL7hqU+0uZ8oF91t44ns=" },
    },
    {
      domain: "directory2.vextr.app",
      pubkey: "d8488fae1a402a2f97f69177cea30ffe37af48a466c20e0c16b3a752d1efdc47",
      oprfKeys: { "tel/circle/1": "Fh/dUUKE7Q5SKcSlEKmn4UXikCC7VNu1saftF/XwdhA=" },
    },
  ],
  roles: DEFAULT_ROLES,
  syncRelays: ["wss://evolu.eu.freedomrelay.dev", "wss://evolu.linky.fit"],
  photoServers: ["https://media.vextr.app", "https://nostr.download"],
  pushService: { domain: "push.vextr.app" },
  movedPhotoServers: { "https://media.vextr.roguedave.codes": "https://media.vextr.app" },
  priceSources: ["https://api.coinbase.com", "https://api.yadio.io", "https://blockchain.info"],
  profileRelays: ["wss://relay.primal.net", "wss://purplepag.es"],
  signerRelays: ["wss://relay.primal.net", "wss://relay.ditto.pub"],
  linkyRelays: ["wss://nostr.linky.fit", "wss://nostr.eu.freedomrelay.dev"],
  webApp: "https://web.vextr.app",
};

/** `EXPO_PUBLIC_VEXTR` replaces parts of the defaults for development, as JSON. Expo puts it into the bundle. */
export function readConfig(json = process.env.EXPO_PUBLIC_VEXTR): Config {
  if (!json) return DEFAULTS;
  const changes = JSON.parse(json) as Partial<Config>;
  if (changes.isTest) allowLocalServers(changes.localHost);
  return { ...DEFAULTS, ...changes };
}

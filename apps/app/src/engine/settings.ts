import type { Hex, Identifier, Month, NostrEvent, RelayLimits, RelayUrl } from "@vextr/core";
import type { PassKeys } from "@vextr/service-client";
import type { Notifications, Preferences } from "@/model/account";
import type { Filters } from "@/model/filters";
import type { SetupCard } from "@/model/market";
import type { NostrVia } from "@/model/nostr";
import type { Language } from "@/model/shared";
import type { DirectoryConfig } from "./config";
import type { StoredPicture, Tables } from "./storage/tables";
import { rowId } from "./storage/tables";

/** Added to the pinned relays. All of them carry my inboxes, and only those that fit carry my offers, see `fitsMarket`. */
export type OwnRelay = { readonly url: RelayUrl; readonly market: boolean };

/** What an account keeps under one name. Null means the default. */
export type Settings = {
  readonly name: string;
  readonly photo: StoredPicture;
  readonly mainPhone: string;
  readonly isRecoveryKeySaved: boolean;
  /** The version of the rules I agreed to. */
  readonly rules: number;
  /** How I signed in to nostr, for devices without the signer. */
  readonly nostrVia: NostrVia;
  readonly preferences: Partial<Preferences>;
  readonly relays: readonly OwnRelay[];
  readonly syncRelays: readonly string[];
  readonly photoServers: readonly string[];
  readonly priceSources: readonly string[];
  readonly directories: readonly DirectoryConfig[];
  /** Asked for, but not every contact is looked up there yet. The old ones stay in use until then. */
  readonly nextDirectories: readonly DirectoryConfig[];
  /** I asked for a lookup of my address book. After a restore, another device goes on with it. */
  readonly wantsLookup: boolean;
};

export type Verifying = {
  readonly number: string;
  /** Null after too many tries: only a new code helps. */
  readonly session: string | null;
  readonly sendAgainAt: number;
};

/** What only this device needs. */
export type LocalSettings = {
  /** False until a restore is over. Before that nothing may be sent. */
  readonly mayBeSent: boolean;
  readonly probes: Readonly<Record<string, { readonly limits: RelayLimits; readonly checkedAt: number }>>;
  readonly filters: Filters;
  readonly dismissed: readonly SetupCard["type"][];
  readonly verifying: Verifying;
  readonly verified: string;
  readonly isLookingUp: boolean;
  /** Added one by one and not looked up yet. The rest of the address book is not asked about. */
  readonly added: readonly Identifier[];
  /** How the last read of the address book ended. */
  readonly contactAccess: "all" | "limited" | "denied" | "imported";
  readonly discoveredAt: number;
  /** When my discovery event was published, by its content. */
  readonly published: Readonly<Record<string, number>>;
  /** Before this time no other event of mine is published again. */
  readonly publishAfter: number;
  /** Before this time no other confirmation of mine is renewed. */
  readonly renewAfter: number;
  /** Confirmations of my identifiers that somebody else holds. */
  readonly foreign: readonly NostrEvent[];
  /** When I put off questions about my own identifiers, by question. */
  readonly postponed: Readonly<Record<string, number>>;
  /** When the pictures of my offers were last looked at. */
  readonly prolongedAt: number;
  /** Discovery hashes of phone numbers that somebody revealed, by verifier and number. */
  readonly revealed: Readonly<Record<string, Hex>>;
  /** Switches that a newer version added are missing. */
  readonly notifications: { readonly isOn: boolean; readonly types: Partial<Notifications["types"]> };
  /** Open questions about a new key of a friend, so that the next start in the background does not tell them again. */
  readonly announced: readonly string[];
  readonly push: {
    /** The app that wakes this one. Null: the system does it from time to time. */
    readonly distributor: string | null;
    /** When the push service was last told, by key and address. */
    readonly registered: Readonly<Record<string, number>>;
  };
  readonly rates: { readonly perBitcoin: Readonly<Record<string, number>>; readonly at: number };
  /** The keys of the verifier that report passes are checked with. */
  readonly passKeys: PassKeys;
  /** My report pass of one month. Without a signature when my number got its pass in another account. */
  readonly pass: { readonly month: Month; readonly signature: string | null };
  readonly cleanedAt: number;
  readonly readsLongOffers: boolean;
  readonly isLookupSeen: boolean;
};

type Store<Values> = {
  get<Name extends keyof Values & string>(name: Name): Values[Name] | null;
  set<Name extends keyof Values & string>(name: Name, value: Values[Name] | null): void;
};

/** Writing what is there already does nothing, so work that ends with a setting does not wake itself. */
function createStore<Values>(table: Tables["setting"] | Tables["_value"]): Store<Values> {
  const get = <Name extends keyof Values & string>(name: Name) => (table.get(rowId(name))?.value ?? null) as Values[Name] | null;
  return {
    get,
    set(name, value) {
      if (JSON.stringify(value) === JSON.stringify(get(name))) return;
      if (value === null) table.remove(rowId(name));
      else table.put(rowId(name), { key: name, value });
    },
  };
}

export type SettingsStore = { readonly shared: Store<Settings>; readonly local: Store<LocalSettings> };

export const createSettings = (tables: Tables): SettingsStore => ({
  shared: createStore<Settings>(tables.setting),
  local: createStore<LocalSettings>(tables._value),
});

export function preferencesOf(stored: Partial<Preferences> | null, language: Preferences["language"] = "system"): Preferences {
  return { appearance: "system", currency: "CZK", language, ...stored };
}

export const KNOWN_LANGUAGES: readonly Language[] = ["cs", "sk", "en"];

export function languageOf({ language }: Preferences, systemLanguages: readonly string[]): Language {
  if (language !== "system") return language;
  return KNOWN_LANGUAGES.find((known) => known === systemLanguages[0]) ?? "en";
}


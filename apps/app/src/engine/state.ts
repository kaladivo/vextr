import { computed, signal, type Signal } from "@preact/signals-core";
import {
  circleFromSecret,
  contactSecret,
  currentEpoch,
  epochsToRead,
  hexToBytes,
  isMutual,
  networkFriends,
  parseAttestation,
  pubkeyOf,
  readersFor,
  toNpub,
  unixNow,
  type Attester,
  type Circle,
  type Friend,
  type Hello,
  type Hex,
  type Identifier,
  type Network,
  type OwnEpoch,
  type Reader,
  type RelayRoles,
  type RelayUrl,
  type Token,
} from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import { sorted } from "@/model/list";
import { reachOf } from "@/model/people";
import type { Config, DirectoryConfig } from "./config";
import { createKeys } from "./keys";
import { groups, remember } from "./reactive";
import { createSettings } from "./settings";
import { createTables, type ByServer, type RowOf, type Tables } from "./storage/tables";
import type { Database } from "./storage/database";

/** More would make every message about them longer. */
const MAX_RELAYS = 5;
/** What every reader asks, so two of them are enough to be found. */
const NAMED_RELAYS = 2;

const hostOf = (relay: RelayUrl) => new URL(relay).host;

/** Somebody from my address book, a friend, or both. */
export type Person = {
  readonly id: string;
  readonly name: string;
  readonly identifier: Identifier | null;
  readonly number: string | null;
  readonly npub: string | null;
  readonly leftOut: boolean;
  /** All directories answered, so the number connects me to others. */
  readonly connects: boolean;
  readonly friend: Friend | null;
};

/**
 * Everything the account knows, computed from its tables. Each value is computed again only when something it was made
 * from has changed. Nothing here writes.
 */
export function createState(config: Config) {
  const database = signal<Database | null>(null);
  const root: Signal<Uint8Array | null> = signal(null);
  const requiredDatabase = () => {
    const open = database.peek();
    if (!open) throw new Error("No account is open");
    return open;
  };
  const tables: Tables = createTables(requiredDatabase);
  const settings = createSettings(tables);
  const requiredRoot = () => {
    if (!root.value) throw new Error("No account is open");
    return root.value;
  };
  const keys = createKeys(requiredRoot);
  /** Changes once a minute, for everything that gets old. */
  const minute = signal(unixNow());

  // Servers

  /** A directory of the app keeps its key when its address changes. */
  const whereNow = (stored: readonly DirectoryConfig[] | null) =>
    stored?.map((directory) => config.directories.find(({ pubkey }) => pubkey === directory.pubkey) ?? directory);
  const directories = computed(() => whereNow(settings.shared.get("directories")) ?? config.directories);
  /** The ones to use from now on. Their lookup may still be running. */
  const wantedDirectories = computed(() => whereNow(settings.shared.get("nextDirectories")) ?? directories.value);
  const attesters: readonly Attester[] = [config.verifier];
  const ownRelays = computed(() => settings.shared.get("relays") ?? []);
  /** Those of the app, and those of directories that I added. */
  const roles = computed((): RelayRoles => {
    const all = [config.roles, ...directories.value.flatMap(({ relays }) => relays ?? [])];
    const union = (use: keyof RelayRoles) => [...new Set(all.flatMap((one) => one[use]))];
    return { inbox: union("inbox"), market: union("market") };
  });
  /** Named in what strangers read. A relay of my own would show them that all my offers are from one person. */
  const offerRelays = computed(() => roles.value.market.slice(0, NAMED_RELAYS));
  /** Named in my discovery events, which everyone can read. */
  const publicInbox = computed(() => roles.value.inbox.slice(0, MAX_RELAYS));
  /** Named to friends, so that they also reach me where I read. */
  const myRelays = computed(() => {
    const own = ownRelays.value.flatMap(({ url, market }) => (market ? [url] : []));
    return [...new Set([...offerRelays.value, ...own])].slice(0, MAX_RELAYS);
  });
  /** Where I read my inboxes. My own come before those of directories, because not all of them are named. */
  const inboxRelays = computed(() => [...new Set([...config.roles.inbox, ...ownRelays.value.map(({ url }) => url), ...roles.value.inbox])]);
  /** Named to friends. */
  const namedInbox = computed(() => inboxRelays.value.slice(0, MAX_RELAYS));
  /** Chosen by me or a directory. A relay that somebody else names would learn my address, so it is never contacted. */
  const trustedRelays = computed(
    (): ReadonlySet<RelayUrl> =>
      new Set([...roles.value.inbox, ...roles.value.market, ...ownRelays.value.map(({ url }) => url), ...clubs.value.flatMap(({ relays }) => relays)]),
  );
  const trusted = (relays: readonly RelayUrl[]) => relays.filter((relay) => trustedRelays.value.has(relay));
  const trustedHosts = computed(() => new Set([...trustedRelays.value].map(hostOf)));
  /** For everything about my npub. A relay with my circles must not learn who I am on nostr, on no path of its host. */
  const apart = (relays: readonly RelayUrl[]) => relays.filter((relay) => !trustedHosts.value.has(hostOf(relay)));

  // Me

  /** Those that the verifier signed. */
  const attestationsIn = remember((hello: Hello) => hello.attestations.flatMap((event) => parseAttestation(secp, event, attesters, unixNow()) ?? []));
  const identities = computed(() => [...tables.identity.rows().values()].filter(({ removed }) => !removed));
  const checkedIdentities = computed(() =>
    identities.value.flatMap(({ identifier, attestation: event }) => {
      const attestation = event && parseAttestation(secp, event, attesters, unixNow());
      return attestation ? [{ identifier, attestation }] : [];
    }),
  );
  /** Mine that the verifier confirms now. */
  const attestations = computed(() => checkedIdentities.value.filter(({ attestation }) => attestation.expiresAt > minute.value));

  // People

  const circles = new WeakMap<ByServer, { readonly servers: string; readonly circle: Circle | null }>();
  /** Null until every directory has answered. */
  function circleOf(outputs: ByServer | null): Circle | null {
    if (!outputs) return null;
    const servers = directories.value.map(({ pubkey }) => pubkey).join();
    const known = circles.get(outputs);
    if (known?.servers === servers) return known.circle;
    const secret = contactSecret(
      directories.value.map(({ domain, pubkey }) => ({ domain, output: outputs[pubkey] === undefined ? null : hexToBytes(outputs[pubkey]) })),
    );
    const circle = secret && circleFromSecret(secp, secret);
    circles.set(outputs, { servers, circle });
    return circle;
  }

  const friendOf = remember(({ id: _id, name: _name, leftOut: _leftOut, saidAt: _saidAt, ...row }: RowOf<"friend">): Friend => ({
    ...row,
    helloSent: row.helloSent ?? false,
    lostCircle: row.lostCircle ?? false,
    // A device that did not know of the block may have taken the person back.
    removed: (row.removed || row.blocked) ?? false,
    blocked: row.blocked ?? false,
    grant: row.grant && { ...row.grant, seed: hexToBytes(row.grant.seed) },
  }));
  /** Also the removed ones, because they must not come back. */
  const friends = computed(() => [...tables.friend.rows().values()].map(friendOf));
  const clubs = computed(() => [...tables.club.rows().values()].filter(({ left }) => !left));
  const clubCircle = remember((club: RowOf<"club">) => circleFromSecret(secp, hexToBytes(club.secret)));

  const contactsByIdentifier = computed(() => new Map([...tables.contact.rows().values()].map((row) => [row.identifier, row])));
  /** Without the blocked ones, so nothing goes through their numbers either. */
  const people = computed((): readonly Person[] => {
    const known = contactsByIdentifier.value;
    const blocked = [...tables.friend.rows().values()].filter((row) => row.blocked);
    const hidden = new Set([...identities.value, ...blocked].map(({ identifier }) => identifier));
    const found = new Map<Identifier, RowOf<"friend">>();
    const others: Person[] = [];
    for (const row of tables.friend.rows().values()) {
      if (row.removed || row.blocked) continue;
      if (row.identifier && known.has(row.identifier)) found.set(row.identifier, row);
      else others.push(personOf(row.id, row.identifier, row, null));
    }
    const contacts = [...known.values()].flatMap((contact) => {
      const friend = found.get(contact.identifier) ?? null;
      return hidden.has(contact.identifier) ? [] : [personOf(contact.id, contact.identifier, friend, contact)];
    });
    return [...contacts, ...others];
  });

  function personOf(id: string, identifier: Identifier | null, friend: RowOf<"friend"> | null, contact: RowOf<"contact"> | null): Person {
    const isTel = identifier?.startsWith("tel:") ?? false;
    return {
      id,
      identifier,
      name: friend?.name || contact?.name || "",
      number: isTel && identifier ? identifier.slice("tel:".length) : null,
      npub: identifier?.startsWith("nostr:") ? toNpub(pubkeyOf(identifier as `nostr:${string}`)) : null,
      leftOut: (contact ? contact.leftOut : friend?.leftOut) ?? false,
      connects: isTel && circleOf(contact?.outputs ?? null) !== null,
      friend: friend && friendOf(friend),
    };
  }

  const peopleById = computed(() => new Map(people.value.map((person) => [person.id, person])));
  const peopleByIdentifier = computed(() => new Map(people.value.flatMap((person) => (person.identifier ? [[person.identifier, person]] : []))));
  const peopleByPeer = computed(() => new Map(people.value.flatMap((person) => (person.friend ? [[person.friend.peer, person]] : []))));

  /** How many people my friends can pass an offer on to. */
  const reach = computed(() => reachOf(people.value.flatMap(({ friend, leftOut }) => (friend && isMutual(friend) && !leftOut ? [friend.friendStep] : []))));

  // My circle

  const epochs = computed((): readonly OwnEpoch[] =>
    [...tables.epoch.rows().values()].map(({ epochId, time, relays }) => ({ id: epochId, time, relays })),
  );
  const grantees = groups(() => tables.grantee.rows().values(), ({ epochId }) => epochId);
  const sentTo = (epochId: Hex): ReadonlySet<Hex> => new Set(grantees.value.get(epochId)?.map(({ peer }) => peer));
  const epoch = computed(() => currentEpoch(epochs.value));

  const tokens = computed((): readonly Token[] => {
    const uses = [...tables.tokenUse.rows().values()];
    return [...tables.token.rows().values()].map(({ token, expiresAt }) => {
      const own = uses.filter((use) => use.token === token);
      const [first] = sorted(own, (a, b) => a.sentAt - b.sentAt || (a.peer < b.peer ? -1 : 1));
      return { token, expiresAt, usedBy: first?.peer ?? null };
    });
  });

  // Who reads what

  const networkFriend = remember((friend: Friend) => networkFriends(secp, [friend]));
  const network = computed((): Network => {
    const telIdentities = identities.value.filter(({ identifier }) => identifier.startsWith("tel:"));
    return {
      own: epochsToRead(epochs.value, friends.value, sentTo, minute.value).map(({ id, relays }) => ({ ...keys.epoch(id), relays: trusted(relays) })),
      ownNumbers: telIdentities.flatMap(({ outputs }) => circleOf(outputs) ?? []),
      contacts: people.value.flatMap(({ identifier, leftOut }) => {
        const circle = identifier && circleOf(contactsByIdentifier.value.get(identifier)?.outputs ?? null);
        return circle ? [{ identifier, circle, excluded: leftOut }] : [];
      }),
      friends: friends.value.flatMap(networkFriend).map((friend) => ({ ...friend, relays: trusted(friend.relays) })),
      clubs: clubs.value.map((club) => ({ circle: clubCircle(club), relays: trusted(club.relays) })),
      marketRelays: roles.value.market,
    };
  });
  /** Without the friends I left out. Their offers still reach me. */
  const postingNetwork = computed((): Network => {
    const { friends: all, ...others } = network.value;
    return { ...others, friends: all.filter(({ peer }) => !peopleByPeer.value.get(peer)?.leftOut) };
  });
  const readers = computed((): ReadonlyMap<Hex, Reader> => new Map(readersFor(network.value).map((reader) => [reader.circle.key.pk, reader])));

  return {
    config,
    database,
    root,
    requiredRoot,
    requiredDatabase,
    tables,
    settings,
    keys,
    minute,
    directories,
    wantedDirectories,
    attesters,
    ownRelays,
    roles,
    offerRelays,
    publicInbox,
    myRelays,
    inboxRelays,
    namedInbox,
    trustedRelays,
    trusted,
    apart,
    attestationsIn,
    identities,
    attestations,
    circleOf,
    friendOf,
    friends,
    people,
    peopleById,
    peopleByIdentifier,
    peopleByPeer,
    reach,
    epochs,
    epoch,
    sentTo,
    tokens,
    clubs,
    clubCircle,
    network,
    postingNetwork,
    readers,
  };
}

export type State = ReturnType<typeof createState>;

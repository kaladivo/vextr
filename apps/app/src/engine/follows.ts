import { batch, computed, signal } from "@preact/signals-core";
import {
  CONTACT_KIND,
  contactsIn,
  currentSets,
  isNip44Payload,
  isUnwanted,
  nostrIdentifier,
  parsePrivateTags,
  parseRelayUrl,
  query,
  readName,
  SignerError,
  toNpub,
  type Filter,
  type Hex,
  type Lane,
  type ListedContact,
  type NostrEvent,
  type NostrIdentifier,
  type RelayUrl,
  type Signer,
  type Tag,
} from "@vextr/core";
import { sorted } from "@/model/list";
import type { PrivateLists } from "@/model/nostr";
import type { Relays } from "./relays";
import type { State } from "./state";
import { rowId } from "./storage/tables";

const AUTHORS_PER_QUERY = 200;
const MAX_FOLLOWS = 5000;
const MAX_SETS = 100;
/** Of my own relay list. */
const MAX_WRITE_RELAYS = 3;
/** A signer may ask the user about every list. */
const MAX_REFUSALS = 2;
/** Milliseconds for the other relays after one has answered. */
const PATIENCE = 2000;
/** Milliseconds for one question, also when no relay answers. */
const TIMEOUT = 10_000;
/** Milliseconds between two looks at the names, which arrive one by one. */
const NAMES_INTERVAL = 250;
const [PROFILE, RELAY_LIST] = [0, 10002];

export type KnownFollow = { readonly id: string; readonly name: string; readonly picture: string | null; readonly npub: string; readonly identifier: NostrIdentifier };

/** As long as there is nobody to show. */
type Nobody = { readonly state: "loading" | "none" } | { readonly state: "failed"; readonly reason: "offline" | "no answer" };

type Me = {
  pubkey(): Hex | null;
  /** Null when it cannot be reached. */
  signer(): Promise<Signer | null>;
};

/** Whom I follow on nostr or keep in a list there. Only read, never written. */
export function createFollows({ config, apart, tables }: State, relays: Relays, me: Me) {
  const people = signal<readonly KnownFollow[]>([]);
  const allowed = signal<ReadonlySet<string>>(new Set());
  const nobody = signal<Nobody>({ state: "loading" });
  const access = signal<PrivateLists["access"]>("open");
  const linky = signal<PrivateLists["linky"]>("not asked");

  let events: readonly NostrEvent[] = [];
  const privateTags = new Map<Hex, readonly Tag[]>();
  const refused = new Set<Hex>();
  const askedNames = new Set<Hex>();
  /** From the newest profile of each. */
  const profiles = new Map<Hex, ReturnType<typeof profileOf>>();
  let namesTimer: ReturnType<typeof setTimeout> | undefined;
  /** What the relays of Linky answered. */
  let linkyAnswer: { readonly ids: ReadonlySet<Hex>; readonly isComplete: boolean } | null = null;
  let sources: readonly RelayUrl[] = [];

  let isPageOpen = false;
  let isAsked = false;
  /** Goes up when everything starts anew, so that late answers are ignored. */
  let round = 0;
  /** One at a time. */
  let opening = Promise.resolve();

  const profileRelays = () => apart(config.profileRelays);

  /** Where I publish, as NIP-65 says. */
  const writeRelays = (list: NostrEvent | undefined): RelayUrl[] =>
    apart((list?.tags ?? []).flatMap(([name, relay, use]) => (name === "r" && use !== "read" ? (parseRelayUrl(relay) ?? []) : []))).slice(0, MAX_WRITE_RELAYS);

  async function ask(asked: readonly RelayUrl[], filter: Filter, timeout = TIMEOUT) {
    const pool = relays.pool();
    return pool ? query(pool, { lane: "signer", relays: asked, filter, maxEvents: MAX_FOLLOWS, patience: PATIENCE, timeout }) : { events: [], problems: asked };
  }

  const sets = () =>
    sorted(
      currentSets(events).filter(({ id, tags }) => !isUnwanted([...tags, ...(privateTags.get(id) ?? [])])),
      (a, b) => b.created_at - a.created_at,
    ).slice(0, MAX_SETS);

  function contacts() {
    const found = new Map<Hex, { readonly petname: string | null; readonly isPublic: boolean }>();
    const add = (listed: readonly ListedContact[], isPublic: boolean) => {
      for (const { pubkey, petname } of listed) {
        const known = found.get(pubkey);
        if (pubkey === me.pubkey() || (!known && found.size >= MAX_FOLLOWS)) continue;
        found.set(pubkey, { petname: known?.petname ?? petname, isPublic: isPublic || known?.isPublic === true });
      }
    };
    // Sets first, because they are chosen more carefully than follows.
    for (const { id, tags } of sets()) {
      add(contactsIn(privateTags.get(id) ?? []), false);
      add(contactsIn(tags), true);
    }
    add(contactsIn(newest(events.filter(({ kind }) => kind === CONTACT_KIND.follows))?.tags ?? []), true);
    return found;
  }

  /** Each relay only for those whom the ones before did not know, because some send every old version of a profile. */
  async function askNames(pubkeys: readonly Hex[], asked: readonly RelayUrl[], lane: Lane) {
    const missing = pubkeys.filter((pubkey) => !askedNames.has(pubkey));
    for (const pubkey of missing) askedNames.add(pubkey);
    const current = round;
    for (const relay of asked) {
      const nameless = missing.filter((pubkey) => !profiles.has(pubkey));
      if (current !== round || nameless.length === 0) return;
      await askProfiles(relay, nameless, lane);
    }
  }

  /** Ends when the relay is silent, too, but what it sends later still counts. */
  function askProfiles(relay: RelayUrl, pubkeys: readonly Hex[], lane: Lane): Promise<void> {
    const current = round;
    const batches = Array.from({ length: Math.ceil(pubkeys.length / AUTHORS_PER_QUERY) }, (_, i) => pubkeys.slice(i * AUTHORS_PER_QUERY, (i + 1) * AUTHORS_PER_QUERY));
    return new Promise((resolve) => {
      let silence = setTimeout(resolve, PATIENCE);
      relays.pool()?.subscribe({
        lane,
        live: false,
        requests: batches.map((authors) => ({ relay, filter: { kinds: [PROFILE], authors } })),
        onEvent(profile) {
          clearTimeout(silence);
          silence = setTimeout(resolve, PATIENCE);
          if (current !== round || (profiles.get(profile.pubkey)?.at ?? -1) >= profile.created_at) return;
          profiles.set(profile.pubkey, profileOf(profile));
          namesTimer ??= setTimeout(show, NAMES_INTERVAL);
        },
        onDone: resolve,
      });
    });
  }

  function show() {
    clearTimeout(namesTimer);
    namesTimer = undefined;
    const found = [...contacts()];
    const those = (isPublic: boolean) => found.flatMap(([pubkey, contact]) => (contact.isPublic === isPublic ? [pubkey] : []));
    // On another connection than my npub, because a relay must not learn who is in my private lists.
    void askNames(those(true), sources, "signer");
    void askNames(those(false), profileRelays(), "contacts");
    people.value = found.flatMap(([pubkey, { petname }]) => {
      const identifier = nostrIdentifier(pubkey);
      if (!identifier) return [];
      const npub = toNpub(pubkey);
      const id = rowId(identifier);
      const profile = profiles.get(pubkey);
      const picture = profile ? profile.picture : tables._profile.get(id)?.url ?? null;
      return [{ id, identifier, npub, picture, name: profile?.name ?? petname ?? shortNpub(npub) }];
    });
    batch(() => {
      for (const { id, npub, name, picture } of people.peek()) {
        const contact = tables.contact.get(id);
        if (!contact) continue;
        if (contact.name === shortNpub(npub) && name !== contact.name) tables.contact.change(id, { name });
        if (picture !== (tables._profile.get(id)?.url ?? null)) {
          if (picture) tables._profile.put(id, { url: picture });
          else tables._profile.remove(id);
        }
      }
    });
  }

  async function decrypt(content: string): Promise<string> {
    const signer = await me.signer();
    if (!signer) throw new SignerError("unreachable", "No signer");
    return signer.nip44Decrypt(signer.publicKey, content);
  }

  async function openLists() {
    const current = round;
    const next = () => (isPageOpen ? sets().find(({ id }) => !privateTags.has(id) && !refused.has(id)) : undefined);
    for (let list = next(); list; list = next()) {
      if (!isNip44Payload(list.content)) {
        privateTags.set(list.id, []);
        continue;
      }
      access.value = "opening";
      try {
        const text = await decrypt(list.content);
        if (current !== round) return;
        privateTags.set(list.id, parsePrivateTags(text));
      } catch (error) {
        if (current !== round) return;
        const code = error instanceof SignerError ? error.code : "refused";
        if (code === "invalid") privateTags.set(list.id, []);
        else refused.add(list.id);
        if (refused.size > 0 && (code !== "refused" || refused.size >= MAX_REFUSALS)) break;
      }
    }
    batch(() => {
      show();
      access.value = refused.size > 0 ? "not opened" : "open";
      if (linkyAnswer) linky.value = judge(linkyAnswer);
    });
  }
  const open = () => (opening = opening.then(openLists));

  function judge({ ids, isComplete }: NonNullable<typeof linkyAnswer>): PrivateLists["linky"] {
    const hasSomebody = sets().some(({ id, tags }) => {
      const hidden = privateTags.get(id);
      return ids.has(id) && (!hidden || contactsIn([...tags, ...hidden]).length > 0);
    });
    if (hasSomebody) return "found";
    return isComplete ? "nothing found" : "no answer";
  }

  async function load() {
    const pubkey = me.pubkey();
    if (!pubkey || !relays.pool()) return;
    reset(true);
    isAsked = true;
    const current = round;
    const mine = { kinds: [RELAY_LIST, ...Object.values(CONTACT_KIND)], authors: [pubkey] };
    const asked = profileRelays();
    const first = await ask(asked, mine);
    if (current !== round) return;
    const own = writeRelays(newest(first.events.filter(({ kind }) => kind === RELAY_LIST))).filter((relay) => !asked.includes(relay));
    sources = [...asked, ...own];
    events = first.events;
    show();
    // A newer version may be there. Their time is short, because the others have answered.
    const second = await ask(own, mine, PATIENCE);
    if (current !== round) return;
    events = [...events, ...second.events];
    const hasList = events.some(({ kind }) => kind !== RELAY_LIST);
    const isAnswered = asked.length > 0 && first.problems.length + second.problems.length === 0;
    if (!hasList && !isAnswered) {
      nobody.value = { state: "failed", reason: relays.isOffline.peek() ? "offline" : "no answer" };
      return;
    }
    show();
    await open();
    if (current === round) nobody.value = { state: "none" };
  }

  function loadWanted() {
    if (isPageOpen && !isAsked) void load();
  }

  function reset(keepPermissions = false) {
    round++;
    clearTimeout(namesTimer);
    namesTimer = undefined;
    isAsked = false;
    events = sources = [];
    linkyAnswer = null;
    for (const known of [privateTags, refused, askedNames, profiles]) known.clear();
    opening = Promise.resolve();
    batch(() => {
      people.value = [];
      if (!keepPermissions) allowed.value = new Set();
      nobody.value = { state: "loading" };
      access.value = "open";
      linky.value = "not asked";
    });
  }

  return {
    allowed,
    pictures: computed(() => {
      const pictures = new Map([...tables._profile.rows()].map(([id, row]) => [id, row.url]));
      for (const { id, picture } of people.value) if (picture) pictures.set(id, picture);
      return pictures;
    }),
    list: computed(() => {
      if (people.value.length > 0) return { state: "ready", all: people.value } as const;
      return access.value === "opening" ? ({ state: "loading" } as const) : nobody.value;
    }),
    privateLists: computed((): PrivateLists => ({ access: access.value, linky: linky.value })),
    load: () => void load(),
    loadWanted,
    /** Before that, no relay hears of my npub, and the signer is not asked. */
    openPage() {
      isPageOpen = true;
      loadWanted();
      const isLoaded = nobody.peek().state !== "loading";
      if (isLoaded && access.peek() === "open") void open();
      return () => {
        isPageOpen = false;
      };
    },
    openAgain() {
      refused.clear();
      void open();
    },
    /** These relays carry my circles, so the user decides whether they may learn my npub. */
    async askLinky() {
      const pubkey = me.pubkey();
      if (!pubkey || linky.peek() === "searching") return;
      const current = round;
      linky.value = "searching";
      const { events: found, problems } = await ask(config.linkyRelays, { kinds: [CONTACT_KIND.set], authors: [pubkey] });
      if (current !== round) return;
      events = [...events, ...found];
      linkyAnswer = { ids: new Set(found.map(({ id }) => id)), isComplete: problems.length === 0 };
      void open();
    },
    reset,
  };
}

/** Two versions of one second are told apart by their ids, as NIP-01 says. */
const newest = (events: readonly NostrEvent[]): NostrEvent | undefined => sorted(events, (a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1))[0];

function profileOf({ content, created_at: at }: NostrEvent) {
  let name = null;
  try {
    const profile = JSON.parse(content) as { display_name?: unknown; name?: unknown; picture?: unknown };
    name = readName(profile.display_name) ?? readName(profile.name);
    if (typeof profile.picture === "string" && profile.picture.length <= 2048) {
      const url = new URL(profile.picture);
      if (url.protocol === "https:" && !url.username && !url.password) return { at, name, picture: url.href };
    }
  } catch {
    // A bad picture does not spoil the name.
  }
  return { at, name, picture: null };
}

const shortNpub = (npub: string) => `${npub.slice(0, 10)}…${npub.slice(-4)}`;

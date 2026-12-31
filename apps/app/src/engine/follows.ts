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
const MAX_NAME = 60;
/** Milliseconds for the other relays after one has answered. */
const PATIENCE = 4000;
const [PROFILE, RELAY_LIST] = [0, 10002];

export type KnownFollow = { readonly id: string; readonly name: string; readonly npub: string; readonly identifier: NostrIdentifier };

/** As long as there is nobody to show. */
type Nobody = { readonly state: "loading" | "none" } | { readonly state: "failed"; readonly reason: "offline" | "no answer" };

type Me = {
  pubkey(): Hex | null;
  /** Null when it cannot be reached. */
  signer(): Promise<Signer | null>;
};

/** Whom I follow on nostr or keep in a list there. Only read, never written. */
export function createFollows({ config, apart }: State, relays: Relays, me: Me) {
  const people = signal<readonly KnownFollow[]>([]);
  const nobody = signal<Nobody>({ state: "loading" });
  const access = signal<PrivateLists["access"]>("open");
  const linky = signal<PrivateLists["linky"]>("not asked");

  let events: readonly NostrEvent[] = [];
  const privateTags = new Map<Hex, readonly Tag[]>();
  const refused = new Set<Hex>();
  const askedNames = new Set<Hex>();
  /** Null for people without a profile. */
  const names = new Map<Hex, string | null>();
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

  async function ask(asked: readonly RelayUrl[], filter: Filter, lane: Lane = "signer") {
    const pool = relays.pool();
    return pool ? query(pool, { lane, relays: asked, filter, maxEvents: MAX_FOLLOWS, patience: PATIENCE }) : { events: [], problems: asked };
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

  async function loadNames(pubkeys: readonly Hex[], asked: readonly RelayUrl[], lane: Lane) {
    const missing = pubkeys.filter((pubkey) => !askedNames.has(pubkey));
    for (const pubkey of missing) askedNames.add(pubkey);
    const current = round;
    for (let start = 0; start < missing.length; start += AUTHORS_PER_QUERY) {
      const authors = missing.slice(start, start + AUTHORS_PER_QUERY);
      const { events: profiles } = await ask(asked, { kinds: [PROFILE], authors }, lane);
      if (current !== round) return;
      for (const author of authors) names.set(author, nameIn(newest(profiles.filter(({ pubkey }) => pubkey === author))));
    }
  }

  /** People appear once their names were asked for. */
  async function show() {
    const current = round;
    const found = [...contacts()];
    const those = (isPublic: boolean) => found.flatMap(([pubkey, contact]) => (contact.isPublic === isPublic ? [pubkey] : []));
    // On another connection than my npub, because a relay must not learn who is in my private lists.
    await Promise.all([loadNames(those(true), sources, "signer"), loadNames(those(false), profileRelays(), "contacts")]);
    if (current !== round) return;
    people.value = [...contacts()].flatMap(([pubkey, { petname }]) => {
      const identifier = nostrIdentifier(pubkey);
      if (!identifier || !names.has(pubkey)) return [];
      const npub = toNpub(pubkey);
      return [{ id: rowId(identifier), identifier, npub, name: names.get(pubkey) ?? petname ?? shortNpub(npub) }];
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
    await show();
    if (current !== round) return;
    batch(() => {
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
    reset();
    isAsked = true;
    const current = round;
    const asked = profileRelays();
    const { events: relayLists } = await ask(asked, { kinds: [RELAY_LIST], authors: [pubkey] });
    if (current !== round) return;
    sources = [...new Set([...asked, ...writeRelays(newest(relayLists))])];
    const { events: found, problems } = await ask(sources, { kinds: Object.values(CONTACT_KIND), authors: [pubkey] });
    if (current !== round) return;
    if (found.length === 0 && problems.length >= sources.length) {
      nobody.value = { state: "failed", reason: relays.isOffline.peek() ? "offline" : "no answer" };
      return;
    }
    events = found;
    void open();
    await show();
    if (current === round) nobody.value = { state: "none" };
  }

  function loadWanted() {
    if (isPageOpen && !isAsked) void load();
  }

  function reset() {
    round++;
    isAsked = false;
    events = sources = [];
    linkyAnswer = null;
    for (const known of [privateTags, refused, askedNames, names]) known.clear();
    opening = Promise.resolve();
    batch(() => {
      people.value = [];
      nobody.value = { state: "loading" };
      access.value = "open";
      linky.value = "not asked";
    });
  }

  return {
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
      if (access.peek() === "open") void open();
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

function nameIn(profile: NostrEvent | undefined): string | null {
  try {
    const { display_name: display, name } = JSON.parse(profile?.content ?? "") as { display_name?: unknown; name?: unknown };
    const found = [display, name].find((text): text is string => typeof text === "string" && text.trim() !== "");
    return found?.trim().slice(0, MAX_NAME) ?? null;
  } catch {
    return null;
  }
}

const shortNpub = (npub: string) => `${npub.slice(0, 10)}…${npub.slice(-4)}`;

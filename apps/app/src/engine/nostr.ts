import { batch, computed, signal } from "@preact/signals-core";
import {
  bytesToHex,
  connectBunker,
  connectExtension,
  createLocalSigner,
  hasExtension,
  hexToBytes,
  isMutual,
  nostrIdentifier,
  parseBunkerUri,
  parseNip46Session,
  parseRelayUrl,
  query,
  resumeNip46,
  SignerError,
  startNostrConnect,
  toNpub,
  type Filter,
  type Hex,
  type Identifier,
  type Nip46Options,
  type Nip46Session,
  type NostrEvent,
  type NostrIdentifier,
  type RelayUrl,
  type Signer,
} from "@vextr/core";
import { bech32 } from "@scure/base";
import { secp } from "@vextr/native-crypto";
import { ServerError, type Signer as DirectorySigner } from "@vextr/service-client";
import type { NostrProblem, NostrVia } from "@/model/nostr";
import { fail, succeed } from "@/model/outcome";
import type { Device } from "./device/device";
import { hashNameOf, isNetworkProblem, NotVerified, type Directories } from "./directories";
import type { DiscoveryLoop } from "./discovery";
import type { Relays } from "./relays";
import type { State } from "./state";
import { rowId } from "./storage/tables";

const SECRET = "vextr.signer";
const AUTHORS_PER_QUERY = 200;
const MAX_FOLLOWS = 5000;
/** Of my own relay list. */
const MAX_WRITE_RELAYS = 3;
const [PROFILE, CONTACT_LIST, RELAY_LIST] = [0, 3, 10002];

/** What this device needs to use the signer again after a restart. An extension is asked for the key each time. */
type Stored =
  | { readonly via: "signer"; readonly session: Nip46Session }
  | { readonly via: "key"; readonly key: Hex }
  | { readonly via: "extension" };

export type KnownFollow = { readonly id: string; readonly name: string; readonly npub: string; readonly identifier: NostrIdentifier };
type FollowList = { readonly state: "loading" | "none" } | { readonly state: "failed"; readonly reason: "offline" | "no answer" } | { readonly state: "ready"; readonly all: readonly KnownFollow[] };

/** My nostr identity, which stays in its signer, and the people it follows. */
export function createNostr(state: State, relays: Relays, directories: Directories, discovery: DiscoveryLoop, device: Device) {
  const { tables, settings, identities } = state;
  const { verifier } = state.config;
  const waiting = signal<{ readonly via: NostrVia; readonly link: string | null } | null>(null);
  const problem = signal<NostrProblem | null>(null);
  const signer = signal<Signer | null>(null);
  const identity = computed(() => identities.value.find(({ identifier }) => identifier.startsWith("nostr:")) ?? null);
  /** Goes up with every login, so that the answer to a cancelled one is ignored. */
  let attempt = 0;
  let cancel = () => {};

  async function signIn(via: NostrVia, connect: (show: (link: string) => void) => Promise<{ readonly signer: Signer; readonly stored: Stored }>) {
    const current = ++attempt;
    batch(() => {
      waiting.value = { via, link: null };
      problem.value = null;
    });
    try {
      const { signer: connected, stored } = await connect((link) => {
        waiting.value = { via, link };
      });
      if (current !== attempt) return connected.close();
      await confirm(connected).catch((error: unknown) => {
        connected.close();
        throw error;
      });
      if (current !== attempt) return connected.close();
      await device.secrets.write(SECRET, JSON.stringify(stored));
      signer.value = connected;
      settings.shared.set("nostrVia", via);
      follows.value = { state: "loading" };
      isAsked = false;
      loadWanted();
    } catch (error) {
      if (current === attempt) problem.value = problemOf(error, relays.isOffline.peek());
    } finally {
      if (current === attempt) waiting.value = null;
    }
  }

  /** The verifier ties the npub to a key of mine, so friends can find me by it. */
  async function confirm(connected: Signer) {
    const identifier = nostrIdentifier(connected.publicKey);
    if (!identifier) throw new NotVerified();
    const owner: DirectorySigner = {
      pubkey: connected.publicKey,
      signEvent: async (template) => {
        const event = await connected.signEvent(template);
        return { ...event, tags: event.tags.map((tag) => [...tag]) };
      },
    };
    const attestation = await directories.clientOf(verifier).verifyNostr(owner, directories.keyFor(identifier).pubkey);
    const before = identity.peek();
    batch(() => {
      if (before && before.identifier !== identifier) tables.identity.change(before.id, { removed: true });
      directories.storeAttestation(identifier, attestation);
    });
  }

  function remoteOptions(onSession: (session: Nip46Session) => void): Nip46Options {
    const pool = relays.pool();
    if (!pool) throw new SignerError("unreachable", "No connections");
    return { secp, pool, onSession, onAuthUrl: device.openLink };
  }
  const save = (session: Nip46Session) => void device.secrets.write(SECRET, JSON.stringify({ via: "signer", session } satisfies Stored));

  /** The session arrives before the signer does. */
  async function remote(connect: (options: Nip46Options) => Promise<Signer>) {
    let session: Nip46Session | undefined;
    const options = remoteOptions((next) => {
      session = next;
      if (signer.peek()) save(next);
    });
    const connected = await connect(options);
    if (!session) throw new SignerError("invalid", "No session");
    return { signer: connected, stored: { via: "signer", session } as const };
  }

  async function resume(): Promise<Signer | null> {
    const stored = readStored(await device.secrets.read(SECRET));
    if (!stored || !identity.peek()) return null;
    if (stored.via === "key") return createLocalSigner(secp, hexToBytes(stored.key));
    if (stored.via === "signer") return resumeNip46(stored.session, remoteOptions(save));
    return connectExtension(secp);
  }

  // Follows

  const follows = signal<FollowList>({ state: "loading" });
  const chosen = signal<ReadonlySet<string>>(new Set());
  /** The screen with my follows was opened. Before that, no relay hears of my npub. */
  let isWanted = false;
  let isAsked = false;

  function loadWanted() {
    if (!isWanted || isAsked || !identity.peek() || !relays.pool()) return;
    isAsked = true;
    void loadFollows();
  }

  /** Where I publish, as NIP-65 says. */
  const writeRelays = (list: NostrEvent | null): RelayUrl[] =>
    state.apart((list?.tags ?? []).flatMap(([name, relay, use]) => (name === "r" && use !== "read" ? (parseRelayUrl(relay) ?? []) : []))).slice(0, MAX_WRITE_RELAYS);

  async function loadFollows() {
    const mine = identity.peek();
    const pool = relays.pool();
    if (!mine || !pool) return;
    follows.value = { state: "loading" };
    const pubkey = mine.identifier.slice("nostr:".length);
    const profileRelays = state.apart(state.config.profileRelays);
    const load = (asked: readonly RelayUrl[], filter: Filter) => query(pool, { lane: "signer", relays: asked, filter, maxEvents: MAX_FOLLOWS });
    const { events: lists } = await load(profileRelays, { kinds: [RELAY_LIST], authors: [pubkey] });
    const sources = [...new Set([...profileRelays, ...writeRelays(newest(lists))])];
    const { events, problems } = await load(sources, { kinds: [CONTACT_LIST], authors: [pubkey] });
    const list = newest(events);
    if (!list) {
      const isSilent = problems.length >= sources.length;
      follows.value = isSilent ? { state: "failed", reason: relays.isOffline.peek() ? "offline" : "no answer" } : { state: "none" };
      return;
    }
    const pubkeys = [...new Set(list.tags.flatMap(([name, value]) => (name === "p" && value && nostrIdentifier(value) ? [value.toLowerCase()] : [])))].slice(0, MAX_FOLLOWS);
    if (pubkeys.length === 0) {
      follows.value = { state: "none" };
      return;
    }
    const names = new Map<Hex, string>();
    for (let start = 0; start < pubkeys.length; start += AUTHORS_PER_QUERY) {
      const { events: profiles } = await load(sources, { kinds: [PROFILE], authors: pubkeys.slice(start, start + AUTHORS_PER_QUERY) });
      for (const author of new Set(profiles.map((profile) => profile.pubkey))) {
        const name = nameIn(newest(profiles.filter((profile) => profile.pubkey === author)));
        if (name) names.set(author, name);
      }
    }
    follows.value = {
      state: "ready",
      all: pubkeys.flatMap((followed) => {
        const identifier = nostrIdentifier(followed);
        if (!identifier) return [];
        const npub = toNpub(followed);
        return [{ id: rowId(identifier), identifier, npub, name: names.get(followed) ?? shortNpub(npub) }];
      }),
    };
  }

  async function addChosen() {
    const list = follows.peek();
    const wanted = list.state === "ready" ? list.all.filter(({ id }) => chosen.peek().has(id)) : [];
    if (wanted.length === 0) return fail("nobody chosen");
    batch(() => {
      for (const { id, identifier, name } of wanted) if (!tables.contact.get(id)) tables.contact.put(id, { identifier, name });
    });
    try {
      await lookUp(wanted.map(({ identifier }) => identifier));
      if (!(await discovery.look())) return fail("offline");
    } catch (error) {
      if (error instanceof ServerError && error.code === "quota_exceeded") return fail("limit reached");
      return fail(isNetworkProblem(error) && device.isOffline() ? "offline" : "directory unavailable");
    }
    chosen.value = new Set();
    const onVextr = wanted.filter(({ id }) => state.peopleById.peek().get(id)?.friend).length;
    return succeed({ onVextr, others: wanted.length - onVextr });
  }

  function lookUp(identifiers: readonly Identifier[]) {
    return directories.lookUpNostr(identifiers.filter((identifier) => !tables.contact.get(rowId(identifier))?.hashes?.[hashNameOf(verifier)]));
  }

  return {
    waiting,
    problem,
    signer,
    identity,
    follows,
    chosen,
    loadFollows,
    openFollows() {
      isWanted = true;
      loadWanted();
    },
    addChosen,
    lookUp,
    isFriend: (id: string) => {
      const friend = state.peopleById.value.get(id)?.friend;
      return friend ? isMutual(friend) : false;
    },
    startSigner: () =>
      void signIn("signer", (show) =>
        remote((options) => {
          const signerRelays = state.apart(state.config.signerRelays);
          if (signerRelays.length === 0) throw new SignerError("unreachable", "No relay for signers");
          const connect = startNostrConnect(signerRelays, options);
          cancel = connect.cancel;
          show(connect.uri);
          return connect.signer;
        }),
      ),
    connectSignerLink(link: string) {
      const bunker = parseBunkerUri(link.trim());
      if (!bunker) return void (problem.value = "invalid link");
      void signIn("signer", () => remote((options) => connectBunker(bunker, options)));
    },
    startExtension: () => void signIn("extension", async () => ({ signer: await connectExtension(secp), stored: { via: "extension" } })),
    signInWithKey(text: string) {
      const found = readSecretKey(text);
      if (!found) return void (problem.value = "invalid key");
      void signIn("key", async () => ({ signer: found.signer, stored: { via: "key", key: found.key } }));
    },
    cancelLogin() {
      attempt++;
      cancel();
      batch(() => {
        waiting.value = null;
        problem.value = null;
      });
    },
    async signOut() {
      attempt++;
      const [mine, connected] = [identity.peek(), signer.peek()];
      batch(() => {
        signer.value = null;
        follows.value = { state: "loading" };
        if (mine) tables.identity.change(mine.id, { removed: true });
      });
      await device.secrets.remove(SECRET);
      if (connected && "logout" in connected) await (connected as Signer & { logout(): Promise<void> }).logout();
      else connected?.close();
    },
    hasExtension,
    async start() {
      signer.value = await resume().catch(() => null);
      loadWanted();
    },
    stop() {
      isWanted = isAsked = false;
      attempt++;
      cancel();
      signer.peek()?.close();
      batch(() => {
        signer.value = waiting.value = problem.value = null;
        follows.value = { state: "loading" };
        chosen.value = new Set();
      });
    },
  };
}
export type Nostr = ReturnType<typeof createNostr>;

export const forgetSigner = (device: Device) => device.secrets.remove(SECRET);

function readStored(text: string | null): Stored | null {
  if (!text) return null;
  const stored = JSON.parse(text) as Stored;
  if (stored.via !== "signer") return stored;
  const session = parseNip46Session(stored.session);
  return session && { via: "signer", session };
}

function readSecretKey(text: string): { readonly key: Hex; readonly signer: Signer } | null {
  try {
    const { prefix, bytes } = bech32.decodeToBytes(text.trim().toLowerCase());
    return prefix === "nsec" ? { key: bytesToHex(bytes), signer: createLocalSigner(secp, bytes) } : null;
  } catch {
    return null;
  }
}

const newest = (events: readonly NostrEvent[]): NostrEvent | null =>
  events.reduce<NostrEvent | null>((best, event) => (best && best.created_at >= event.created_at ? best : event), null);

function nameIn(profile: NostrEvent | null): string | null {
  try {
    const { display_name: display, name } = JSON.parse(profile?.content ?? "") as { display_name?: unknown; name?: unknown };
    const found = [display, name].find((text): text is string => typeof text === "string" && text.trim() !== "");
    return found?.trim().slice(0, 60) ?? null;
  } catch {
    return null;
  }
}

export const shortNpub = (npub: string) => `${npub.slice(0, 10)}…${npub.slice(-4)}`;

const PROBLEMS: Readonly<Record<SignerError["code"], NostrProblem>> = {
  refused: "refused",
  timeout: "no answer",
  unreachable: "unreachable",
  closed: "unreachable",
  unsupported: "unsupported",
  invalid: "unsupported",
};

function problemOf(error: unknown, isOffline: boolean): NostrProblem {
  if (error instanceof SignerError) return PROBLEMS[error.code];
  if (error instanceof ServerError && error.code === "wrong_clock") return "wrong clock";
  if (error instanceof ServerError && error.code === "rate_limited") return "too many requests";
  return isOffline ? "offline" : "directory unavailable";
}

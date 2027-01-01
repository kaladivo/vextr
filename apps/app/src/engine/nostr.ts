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
  resumeNip46,
  SignerError,
  startNostrConnect,
  type Hex,
  type Identifier,
  type Nip46Options,
  type Nip46Session,
  type Signer,
} from "@vextr/core";
import { bech32 } from "@scure/base";
import { secp } from "@vextr/native-crypto";
import { ServerError, type Signer as DirectorySigner } from "@vextr/service-client";
import type { NostrLogin, NostrProblem, NostrVia } from "@/model/nostr";
import { fail, succeed } from "@/model/outcome";
import type { Device } from "./device/device";
import { hashNameOf, isNetworkProblem, NotVerified, type Directories } from "./directories";
import type { DiscoveryLoop } from "./discovery";
import { createFollows } from "./follows";
import type { Friends } from "./friends";
import type { Relays } from "./relays";
import type { State } from "./state";
import { rowId } from "./storage/tables";

const SECRET = "vextr.signer";
/** Milliseconds. Some extensions arrive after the page. */
const EXTENSION_INTERVAL = 1000;

/** What this device needs to use the signer again after a restart. An extension is asked for the key each time. */
type Stored =
  | { readonly via: "signer"; readonly session: Nip46Session }
  | { readonly via: "key"; readonly key: Hex }
  | { readonly via: "extension" };

/** My nostr identity, which stays in its signer, and the people it knows. */
export function createNostr(state: State, relays: Relays, friends: Friends, directories: Directories, discovery: DiscoveryLoop, device: Device) {
  const { tables, settings, identities } = state;
  const { verifier } = state.config;
  const waiting = signal<Omit<Extract<NostrLogin, { state: "waiting" }>, "state"> | null>(null);
  const problem = signal<NostrProblem | null>(null);
  const connected = signal<Signer | null>(null);
  const identity = computed(() => identities.value.find(({ identifier }) => identifier.startsWith("nostr:")) ?? null);
  const pubkey = computed((): Hex | null => identity.value?.identifier.slice("nostr:".length) ?? null);
  /** Another device of mine may have connected another npub in the meantime. */
  const signer = computed(() => (connected.value?.publicKey === pubkey.value ? connected.value : null));
  /** Connected on another device, and what signs is only there. */
  const isElsewhere = signal(false);
  const isExtensionHere = signal(hasExtension());
  let extensionTimer: ReturnType<typeof setInterval> | undefined;
  /** Goes up with every login, so that the answer to a cancelled one is ignored. */
  let attempt = 0;
  let cancel = () => {};

  async function signIn(via: NostrVia, connect: (show: (link: string) => void) => Promise<{ readonly signer: Signer; readonly stored: Stored }>) {
    const current = ++attempt;
    batch(() => {
      waiting.value = { via, link: null, page: null };
      problem.value = null;
    });
    try {
      const { signer: found, stored } = await connect((link) => {
        waiting.value = { via, link, page: null };
      });
      if (current !== attempt) return found.close();
      await confirm(found).catch((error: unknown) => {
        found.close();
        throw error;
      });
      if (current !== attempt) return found.close();
      await device.secrets.write(SECRET, JSON.stringify(stored));
      connected.value = found;
      isElsewhere.value = false;
      settings.shared.set("nostrVia", via);
      follows.reset();
      follows.loadWanted();
    } catch (error) {
      if (current === attempt) problem.value = problemOf(error, relays.isOffline.peek());
    } finally {
      if (current === attempt) waiting.value = null;
    }
  }

  /** The verifier ties the npub to a key of mine, so friends can find me by it. */
  async function confirm(found: Signer) {
    const identifier = nostrIdentifier(found.publicKey);
    if (!identifier) throw new NotVerified();
    const owner: DirectorySigner = {
      pubkey: found.publicKey,
      signEvent: async (template) => {
        const event = await found.signEvent(template);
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
    return { secp, pool, onSession, onAuthUrl: openPage };
  }
  /** Browsers block it when it comes too long after a tap, so there is also a button. */
  function openPage(page: string) {
    if (waiting.peek()) waiting.value = { via: "signer", link: null, page };
    device.openLink(page);
  }
  const save = (session: Nip46Session) => void device.secrets.write(SECRET, JSON.stringify({ via: "signer", session } satisfies Stored));

  /** The session arrives before the signer does. */
  async function remote(connect: (options: Nip46Options) => Promise<Signer>) {
    let session: Nip46Session | undefined;
    const options = remoteOptions((next) => {
      session = next;
      if (signer.peek()) save(next);
    });
    const found = await connect(options);
    if (!session) throw new SignerError("invalid", "No session");
    return { signer: found, stored: { via: "signer", session } as const };
  }

  async function resume(stored: Stored): Promise<Signer> {
    if (stored.via === "key") return createLocalSigner(secp, hexToBytes(stored.key));
    if (stored.via === "signer") return resumeNip46(stored.session, remoteOptions(save));
    return connectExtension(secp, state.config.extensionTimeout);
  }

  async function reach() {
    const current = attempt;
    const stored = identity.peek() ? readStored(await device.secrets.read(SECRET)) : null;
    // The key must not stay here after another device has disconnected.
    if (!stored) await device.secrets.remove(SECRET);
    const resumed = stored && (await resume(stored).catch(() => null));
    if (current !== attempt) return resumed?.close();
    const isMine = resumed?.publicKey === pubkey.peek();
    // In an extension the user may only have switched the account.
    isElsewhere.value = !isMine && stored?.via !== "extension";
    if (isMine) connected.value = resumed;
    else resumed?.close();
  }

  let reaching: Promise<void> | null = null;
  /** One attempt at a time, because an extension may ask the user. */
  async function reachSigner(): Promise<Signer | null> {
    if (signer.peek()) return signer.peek();
    reaching ??= reach()
      .catch(() => {})
      .finally(() => {
        reaching = null;
      });
    await reaching;
    return signer.peek();
  }

  const follows = createFollows(state, relays, { pubkey: () => pubkey.peek(), signer: reachSigner });
  const chosen = signal<ReadonlySet<string>>(new Set());
  const isFriend = (id: string) => {
    const friend = state.peopleById.value.get(id)?.friend;
    return friend ? isMutual(friend) : false;
  };
  const blocked = computed(() => new Set(state.friends.value.flatMap((friend) => (friend.blocked && friend.identifier ? [friend.identifier] : []))));
  /** Somebody can become a friend or be blocked after I chose them. */
  const toAdd = computed(() => {
    const list = follows.list.value;
    return list.state === "ready" ? list.all.filter(({ id, identifier }) => chosen.value.has(id) && !isFriend(id) && !blocked.value.has(identifier)) : [];
  });

  async function addChosen() {
    const wanted = toAdd.peek();
    if (wanted.length === 0) return fail("nobody chosen");
    batch(() => {
      for (const { id, identifier, name, picture } of wanted) {
        friends.addContact(identifier, name);
        if (picture) tables._profile.put(id, { url: picture });
      }
    });
    try {
      await lookUp(wanted.map(({ identifier }) => identifier));
      if (!(await discovery.lookNow())) return fail("offline");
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

  /** The app may have been closed before the verifier answered. */
  async function lookUpRest() {
    const left = [...tables.contact.rows().values()].filter(({ identifier, leftOut, hashes }) => identifier.startsWith("nostr:") && !leftOut && hashes === null);
    if (left.length > 0) await lookUp(left.map(({ identifier }) => identifier)).then(discovery.lookSoon, () => {});
  }

  return {
    waiting,
    problem,
    signer,
    isElsewhere,
    isExtensionHere,
    identity,
    follows,
    blocked,
    chosen,
    toAdd,
    addChosen,
    lookUp,
    /** Not when I removed them, or when the verifier was never asked about them. */
    isAdded(id: string) {
      if (chosen.value.has(id)) return false;
      const contact = tables.contact.get(id);
      return contact?.hashes != null && (!contact.leftOut || state.peopleById.value.get(id)?.friend != null);
    },
    isFriend,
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
    startExtension: () => void signIn("extension", async () => ({ signer: await connectExtension(secp, state.config.extensionTimeout), stored: { via: "extension" } })),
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
      const [mine, current] = [identity.peek(), connected.peek()];
      batch(() => {
        connected.value = null;
        chosen.value = new Set();
        follows.reset();
        if (mine) tables.identity.change(mine.id, { removed: true });
      });
      await device.secrets.remove(SECRET);
      if (current && "logout" in current) await (current as Signer & { logout(): Promise<void> }).logout();
      else current?.close();
    },
    async start() {
      if (!device.sleepsInBackground) extensionTimer = setInterval(() => (isExtensionHere.value = hasExtension()), EXTENSION_INTERVAL);
      void lookUpRest();
      await reachSigner();
      follows.loadWanted();
    },
    stop() {
      attempt++;
      cancel();
      clearInterval(extensionTimer);
      connected.peek()?.close();
      batch(() => {
        connected.value = waiting.value = problem.value = null;
        follows.reset();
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
    const { prefix, bytes } = bech32.decodeToBytes(text.replace(/\s/g, "").toLowerCase());
    return prefix === "nsec" ? { key: bytesToHex(bytes), signer: createLocalSigner(secp, bytes) } : null;
  } catch {
    return null;
  }
}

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

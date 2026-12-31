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
import type { NostrProblem, NostrVia } from "@/model/nostr";
import { fail, succeed } from "@/model/outcome";
import type { Device } from "./device/device";
import { hashNameOf, isNetworkProblem, NotVerified, type Directories } from "./directories";
import type { DiscoveryLoop } from "./discovery";
import { createFollows } from "./follows";
import type { Relays } from "./relays";
import type { State } from "./state";
import { rowId } from "./storage/tables";

const SECRET = "vextr.signer";

/** What this device needs to use the signer again after a restart. An extension is asked for the key each time. */
type Stored =
  | { readonly via: "signer"; readonly session: Nip46Session }
  | { readonly via: "key"; readonly key: Hex }
  | { readonly via: "extension" };

/** My nostr identity, which stays in its signer, and the people it knows. */
export function createNostr(state: State, relays: Relays, directories: Directories, discovery: DiscoveryLoop, device: Device) {
  const { tables, settings, identities } = state;
  const { verifier } = state.config;
  const waiting = signal<{ readonly via: NostrVia; readonly link: string | null } | null>(null);
  const problem = signal<NostrProblem | null>(null);
  const signer = signal<Signer | null>(null);
  const identity = computed(() => identities.value.find(({ identifier }) => identifier.startsWith("nostr:")) ?? null);
  const pubkey = (): Hex | null => identity.peek()?.identifier.slice("nostr:".length) ?? null;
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
      follows.reset();
      follows.loadWanted();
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
    return connectExtension(secp, state.config.extensionTimeout);
  }

  let resuming: Promise<void> | null = null;
  /** One attempt at a time, because an extension may ask the user. */
  async function reachSigner(): Promise<Signer | null> {
    if (signer.peek()) return signer.peek();
    const current = attempt;
    resuming ??= resume()
      .catch(() => null)
      .then((resumed) => {
        resuming = null;
        // The user may have switched the account in the extension.
        if (current === attempt && resumed?.publicKey === pubkey()) signer.value = resumed;
        else resumed?.close();
      });
    await resuming;
    return signer.peek();
  }

  const follows = createFollows(state, relays, { pubkey, signer: reachSigner });
  const chosen = signal<ReadonlySet<string>>(new Set());

  async function addChosen() {
    const list = follows.list.peek();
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
      const [mine, connected] = [identity.peek(), signer.peek()];
      batch(() => {
        signer.value = null;
        follows.reset();
        if (mine) tables.identity.change(mine.id, { removed: true });
      });
      await device.secrets.remove(SECRET);
      if (connected && "logout" in connected) await (connected as Signer & { logout(): Promise<void> }).logout();
      else connected?.close();
    },
    hasExtension,
    async start() {
      await reachSigner();
      follows.loadWanted();
    },
    stop() {
      attempt++;
      cancel();
      signer.peek()?.close();
      batch(() => {
        signer.value = waiting.value = problem.value = null;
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
    const { prefix, bytes } = bech32.decodeToBytes(text.trim().toLowerCase());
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

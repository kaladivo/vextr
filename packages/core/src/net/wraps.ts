import type { NostrEvent } from "../event";
import { KIND } from "../kinds";
import type { Hex, KeyPair } from "../secp";
import { sorted } from "../sorted";
import { DAY, HOUR, POINTER_LIFETIME, unixNow, WRAP_NOISE } from "../time";
import type { Pool, RelayRequest, Subscription } from "./pool";
import type { RelayUrl } from "./url";

/** Beyond the noise there is room for wrong clocks, events that waited to be sent, and apps that date wraps further back. */
const WRAP_OVERLAP = WRAP_NOISE + DAY + HOUR;

/** What was received of one key from one relay. Times are in seconds. */
export type SyncPosition = {
  /** Everything up to here. */
  readonly at: number;
  /** Except what is older than this, because there were too many wraps to load at once. The next start goes on there. */
  readonly missingBefore: number | null;
};

/** The app keeps it on disk. */
export type SyncCursor = {
  get(relay: RelayUrl, key: Hex): SyncPosition | undefined;
  set(relay: RelayUrl, key: Hex, position: SyncPosition): void;
};

/** A key whose wraps I want, and the relays that have them. */
export type WrapSource = { readonly key: Hex; readonly relays: readonly RelayUrl[] };

export type WrapHandlers = {
  readonly cursor: SyncCursor;
  /** Wraps the app already has, also from another relay, so that they are not checked and opened again. */
  readonly isKnown?: (id: Hex) => boolean;
  /**
   * Open and store the wrap before returning. That slows the relay down to the speed of this device. If it cannot be
   * stored, throw, and it comes again later. With a database that writes in the background, write the cursor through the
   * same queue. Then the cursor never gets to the disk before the wraps it covers.
   */
  readonly onEvent: (event: NostrEvent, relay: RelayUrl) => void;
  readonly onProblem?: (relay: RelayUrl, reason: string) => void;
};

export type WrapSubscription = {
  /** Call it with the complete list after every change. One key more is one small request. */
  update(sources: readonly WrapSource[]): void;
  stop(): void;
};

/** One key on one relay. */
type Address = { readonly relay: RelayUrl; readonly key: Hex };

/** Keys that one request reads from one relay. */
type Part = {
  /** Without those that nobody wants any more. */
  readonly keys: Set<Hex>;
  readonly asked: number;
  /** While it still reads what is stored, starting it again costs the most. */
  isLoaded(): boolean;
  stop(): void;
};

/** Requests to one relay. Each takes a few subscriptions there. */
const MAX_PARTS = 4;

/**
 * Pointers, bodies and chats: many keys on one connection per relay. New keys are read back as far as pointers live. Put
 * the most important sources first, because a relay may not take them all.
 */
export function subscribeWraps(pool: Pool, sources: readonly WrapSource[], handlers: WrapHandlers): WrapSubscription {
  const partsOf = new Map<RelayUrl, readonly Part[]>();
  const { cursor } = handlers;

  function start(relay: RelayUrl, asked: readonly Hex[]): Part {
    const keys = new Set(asked);
    const loaded = new Set<Hex>();
    const ownCursor: SyncCursor = {
      get: cursor.get,
      set(_, key, position) {
        if (position.missingBefore === null) loaded.add(key);
        // Or it would move past wraps nobody stored.
        if (keys.has(key)) cursor.set(relay, key, position);
      },
    };
    const addresses = asked.map((key) => ({ relay, key }));
    const stop = follow(pool, "market", addresses, { ...handlers, cursor: ownCursor }, unixNow() - POINTER_LIFETIME);
    return { keys, asked: asked.length, isLoaded: () => [...keys].every((key) => loaded.has(key)), stop };
  }

  /** What was read must not be read again, so only the parts that have to start again do. */
  function updateRelay(relay: RelayUrl, wanted: ReadonlySet<Hex>) {
    const parts = partsOf.get(relay) ?? [];
    for (const { keys } of parts) for (const key of keys) if (!wanted.has(key)) keys.delete(key);
    const added = new Set(wanted);
    for (const { keys } of parts) for (const key of keys) added.delete(key);
    const restarted = new Set(parts.filter(({ keys, asked }) => keys.size < asked / 2));
    if (added.size > 0 && restarted.size === 0 && parts.length >= MAX_PARTS) {
      const [cheapest] = sorted(parts, (a, b) => Number(b.isLoaded()) - Number(a.isLoaded()) || a.keys.size - b.keys.size);
      if (cheapest) restarted.add(cheapest);
    }
    const next = [...[...restarted].flatMap(({ keys }) => [...keys]), ...added];
    partsOf.set(relay, [...parts.filter((part) => !restarted.has(part)), ...(next.length > 0 ? [start(relay, next)] : [])]);
    for (const { stop } of restarted) stop();
  }

  function update(wanted: readonly WrapSource[]) {
    const keysOf = new Map([...partsOf.keys()].map((relay) => [relay, new Set<Hex>()]));
    for (const { relay, key } of toAddresses(wanted)) keysOf.set(relay, (keysOf.get(relay) ?? new Set()).add(key));
    for (const [relay, keys] of keysOf) updateRelay(relay, keys);
  }

  update(sources);
  return { update, stop: () => [...partsOf.values()].flat().forEach(({ stop }) => stop()) };
}

/**
 * Wraps for a `D` key, on a connection of its own that logs in with this key when the relay asks. Reads from the
 * beginning, because friendships do not expire.
 */
export function subscribeInbox(
  pool: Pool,
  key: KeyPair,
  relays: readonly RelayUrl[],
  handlers: WrapHandlers,
): () => void {
  return follow(pool, { inbox: key }, toAddresses([{ key: key.pk, relays }]), handlers);
}

function toAddresses(sources: readonly WrapSource[]): Address[] {
  return sources.flatMap(({ key, relays }) => relays.map((relay) => ({ relay, key })));
}

function follow(
  pool: Pool,
  lane: Subscription["lane"],
  addresses: readonly Address[],
  { cursor, isKnown, onEvent, onProblem }: WrapHandlers,
  since?: number,
): () => void {
  const keysOf = new Map<RelayUrl, Set<Hex>>();
  for (const { relay, key } of addresses) keysOf.set(relay, (keysOf.get(relay) ?? new Set()).add(key));
  const common = { lane, overlap: WRAP_OVERLAP, isKnown, onEvent, onProblem };
  const stops: (() => void)[] = [];

  /** Reads on where a request had to give up. Smaller groups keep a flood for one key away from all others. */
  function loadOlder(relay: RelayUrl, keys: readonly Hex[]) {
    const missing = keys.map((key) => cursor.get(relay, key)?.missingBefore ?? 0);
    const until = missing.reduce((a, b) => Math.max(a, b), 0);
    if (until === 0) return;
    const start = since === undefined ? undefined : since - WRAP_OVERLAP;
    const stop = pool.subscribe({
      ...common,
      live: false,
      requests: [{ relay, filter: { kinds: [KIND.wrap], "#p": keys, since: start, until } }],
      onSynced(_, filter, at, missingBefore) {
        const loaded = filter["#p"] ?? [];
        for (const key of loaded) cursor.set(relay, key, { at: cursor.get(relay, key)?.at ?? at, missingBefore });
        if (missingBefore !== null) loadHalves(relay, loaded);
      },
    });
    stops.push(stop);
  }

  /** A single key that is still too much waits for the next start. */
  function loadHalves(relay: RelayUrl, keys: readonly Hex[]) {
    if (keys.length < 2) return;
    const middle = Math.ceil(keys.length / 2);
    loadOlder(relay, keys.slice(0, middle));
    loadOlder(relay, keys.slice(middle));
  }

  const requests = [...keysOf].flatMap(([relay, keys]) => wrapRequests(relay, [...keys], cursor, since));
  for (const [relay, keys] of keysOf) {
    loadOlder(relay, [...keys].filter((key) => typeof cursor.get(relay, key)?.missingBefore === "number"));
  }
  stops.push(
    pool.subscribe({
      ...common,
      requests,
      onSynced(relay, filter, at, missing) {
        const loaded = filter["#p"] ?? [];
        for (const key of loaded) {
          const before = cursor.get(relay, key)?.missingBefore ?? null;
          cursor.set(relay, key, { at, missingBefore: missing === null ? before : Math.max(missing, before ?? 0) });
        }
        if (missing !== null) loadHalves(relay, loaded);
      },
    }),
  );
  return () => {
    for (const stop of stops) stop();
  };
}

/** New keys get their own request, so that adding one friend does not load everybody's history again. */
export function wrapRequests(
  relay: RelayUrl,
  keys: readonly Hex[],
  cursor: SyncCursor,
  since?: number,
): RelayRequest[] {
  const now = unixNow();
  const receivedUpTo = (key: Hex) => cursor.get(relay, key)?.at;
  const fresh = keys.filter((key) => receivedUpTo(key) === undefined);
  const known = keys.filter((key) => receivedUpTo(key) !== undefined);
  // A cursor in the future comes from a clock that was wrong.
  const oldest = known.reduce((at, key) => Math.min(at, receivedUpTo(key) ?? now), now);
  const request = (group: readonly Hex[], from: number | undefined): RelayRequest[] => {
    if (group.length === 0) return [];
    const start = from === undefined ? undefined : from - WRAP_OVERLAP;
    return [{ relay, filter: { kinds: [KIND.wrap], "#p": group, since: start } }];
  };
  return [...request(fresh, since), ...request(known, oldest)];
}

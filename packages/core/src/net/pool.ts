import { verifyEvent, type NostrEvent } from "../event";
import type { Hex, KeyPair, Secp } from "../secp";
import { createBoundedSet } from "./bounded-set";
import { createConnection, type Connection, type ConnectionInfo } from "./connection";
import type { Filter } from "./filter";
import { DEFAULT_LIMITS, type RelayLimits } from "./info";
import { createPacer, type Pacer } from "./pacer";
import type { EventResult } from "./feed";
import type { PublishResult } from "./publisher";
import { createTimer } from "./timer";
import { DEFAULT_TIMING, type Timing } from "./timing";
import { MINUTE, unixNow } from "../time";
import type { RelayUrl } from "./url";

/**
 * What a connection is for. Connections of different lanes never share a socket.
 * `market`: pointers, bodies, chats. `discovery`: wraps sent to `D` keys and the download of discovery events, never an
 * event signed by a `D` key, because that would tell the relay who sends the wraps. `contacts`: discovery events by the
 * hashes of my contacts, when there are too many to download all, and the profiles of people in my private lists.
 * `signer`: NIP-46 and what is asked about my npub.
 */
export type SharedLane = "market" | "discovery" | "contacts" | "signer";

/**
 * Reads the wraps of one key and logs in with it when asked. One socket per key. The only thing to publish here is the
 * discovery event of the same key, and the only one to ask for is what others claim about its hash.
 */
export type InboxLane = { readonly inbox: KeyPair };

export type Lane = SharedLane | InboxLane;

export type RelayStatus = ConnectionInfo & {
  readonly relay: RelayUrl;
  readonly lane: SharedLane | "inbox";
  readonly inboxKey?: Hex;
};

export type RelayRequest = { readonly relay: RelayUrl; readonly filter: Filter };

export type Subscription = {
  readonly lane: Lane;
  /** Each event is delivered once, whichever relay sends it first. */
  readonly requests: readonly RelayRequest[];
  /** False: load what is stored, then call `onDone`. Default true. */
  readonly live?: boolean;
  /** How far before the last contact a reconnect starts, in seconds. */
  readonly overlap?: number;
  /** Events the app already has. Asked before the costly signature check. */
  readonly isKnown?: (id: Hex) => boolean;
  /** Id, signature and filter are already checked. When it throws, the event is loaded again later. */
  readonly onEvent: (event: NostrEvent, relay: RelayUrl) => void;
  /**
   * Everything the relay stored up to `at` (seconds) for the keys in `filter` has been delivered, except what is older
   * than `missingBefore`, because there were too many events.
   */
  readonly onSynced?: (relay: RelayUrl, filter: Filter, at: number, missingBefore: number | null) => void;
  readonly onProblem?: (relay: RelayUrl, reason: string) => void;
  readonly onDone?: () => void;
};

/** A function is called when the event is about to be sent. Use it for wraps, whose date must be fresh. */
export type EventSource = NostrEvent | (() => NostrEvent);

export type PublishOptions = {
  readonly lane: Lane;
  readonly urgent?: boolean;
  /** Asked right before each try. After a no, the relay does not get the event, and the result is `rejected`. */
  readonly isWanted?: (relay: RelayUrl) => boolean;
};

export type Pool = {
  /** Returns a function that ends the subscription. */
  subscribe(subscription: Subscription): () => void;
  /** One promise per relay, in the same order. They never reject. */
  publish(relays: readonly RelayUrl[], event: EventSource, options: PublishOptions): Promise<PublishResult>[];
  status(): RelayStatus[];
  onStatus(listener: (status: RelayStatus[]) => void): () => void;
  /** Closes all sockets and keeps the work. Call it when the app goes to the background. */
  pause(): void;
  resume(): void;
  isPaused(): boolean;
  onResume(listener: () => void): () => void;
  /** Final. Waiting events are reported as failed. */
  close(): void;
};

export type PoolOptions = {
  readonly secp: Secp;
  /**
   * Relays that the user or a directory chose. All others come from other people, who could name hundreds, so only some
   * of them are followed at a time.
   */
  readonly isOwnRelay?: (relay: RelayUrl) => boolean;
  /** Limits found by `probeRelay`. */
  readonly limitsOf?: (relay: RelayUrl) => RelayLimits | undefined;
  readonly timing?: Partial<Timing>;
  /** Receives errors thrown by callbacks, which must not stop the pool. */
  readonly onError?: (error: unknown) => void;
};

/** Includes connections that are idle. */
const MAX_CONNECTIONS = 64;
/** Relays of other people with subscriptions, which can last for weeks. The rest stays free for own relays and for sending. */
const MAX_FOREIGN = 24;
/** Receivers read wraps a day further back than they are dated. */
const MAX_EVENT_AGE = 30 * MINUTE;
const MAX_SEEN = 20_000;
const STATUS_INTERVAL = 100;

type Entry = { readonly relay: RelayUrl; readonly lane: Lane; readonly connection: Connection };

export function createPool(options: PoolOptions): Pool {
  const timing = { ...DEFAULT_TIMING, ...options.timing };
  const entries = new Map<string, Entry>();
  const pacers = new Map<RelayUrl, { events: Pacer; requests: Pacer }>();
  const listeners = new Set<(status: RelayStatus[]) => void>();
  const resumeListeners = new Set<() => void>();
  /** Subscriptions without a place. Each returns true once it has started. */
  const refused = new Set<() => boolean>();
  let state: "running" | "paused" | "closed" = "running";
  let statusDue = false;
  const statusTimer = createTimer(() => {
    statusDue = false;
    for (const listener of listeners) guarded(() => listener(status()));
    for (const start of refused) if (start()) refused.delete(start);
  });

  function guarded(run: () => void) {
    try {
      run();
    } catch (error) {
      options.onError?.(error);
    }
  }

  function changed() {
    if (statusDue || listeners.size + refused.size === 0) return;
    statusDue = true;
    statusTimer.set(STATUS_INTERVAL);
  }

  function pacersOf(relay: RelayUrl) {
    const known = pacers.get(relay);
    if (known) return known;
    const created = { events: createPacer(timing.eventInterval), requests: createPacer(timing.requestInterval) };
    pacers.set(relay, created);
    return created;
  }

  function connectionTo(relay: RelayUrl, lane: Lane): Connection | null {
    const id = `${typeof lane === "string" ? lane : lane.inbox.pk} ${relay}`;
    const known = entries.get(id);
    if (known) return known.connection;
    if (state === "closed" || !makeRoom()) return null;
    const { events, requests } = pacersOf(relay);
    const connection = createConnection({
      relay,
      timing,
      secp: options.secp,
      limits: options.limitsOf?.(relay) ?? DEFAULT_LIMITS,
      eventPacer: events,
      requestPacer: requests,
      inboxKey: typeof lane === "string" ? undefined : lane.inbox,
      onChange: changed,
    });
    if (state === "paused") connection.pause();
    entries.set(id, { relay, lane, connection });
    return connection;
  }

  /** False when other people's relays hold all the places they may have. */
  function mayFollow(relay: RelayUrl, lane: Lane): boolean {
    const isForeign = (entry: Pick<Entry, "relay" | "lane">) =>
      (entry.lane === "market" || entry.lane === "discovery") && !options.isOwnRelay?.(entry.relay);
    if (!isForeign({ relay, lane })) return true;
    const followed = [...entries.values()].filter(
      (entry) => isForeign(entry) && entry.connection.info().subscriptions > 0,
    );
    return followed.length < MAX_FOREIGN || followed.some((entry) => entry.relay === relay && entry.lane === lane);
  }

  function makeRoom(): boolean {
    if (entries.size < MAX_CONNECTIONS) return true;
    for (const [id, { relay, connection }] of entries) {
      const { subscriptions, queued } = connection.info();
      if (subscriptions > 0 || queued > 0) continue;
      connection.close();
      entries.delete(id);
      if (![...entries.values()].some((entry) => entry.relay === relay)) pacers.delete(relay);
      return true;
    }
    return false;
  }

  function status(): RelayStatus[] {
    return [...entries.values()].map(({ relay, lane, connection }) => ({
      ...connection.info(),
      relay,
      ...(typeof lane === "string" ? { lane } : { lane: "inbox", inboxKey: lane.inbox.pk }),
    }));
  }

  function subscribe(subscription: Subscription): () => void {
    const { lane, requests, live = true, overlap = 0, isKnown, onEvent, onSynced, onProblem, onDone } = subscription;
    const seen = createBoundedSet(MAX_SEEN);
    let left = requests.length;
    const done = () => {
      left -= 1;
      if (left <= 0 && onDone) guarded(onDone);
    };
    if (requests.length === 0) setTimeout(done, 0);

    /** Only verified ids are remembered, so a forged copy cannot hide the real event. */
    function receive(event: NostrEvent, relay: RelayUrl): EventResult {
      if (seen.has(event.id) || isKnown?.(event.id)) return "handled";
      if (!verifyEvent(options.secp, event)) return "forged";
      try {
        onEvent(event, relay);
      } catch (error) {
        options.onError?.(error);
        return "lost";
      }
      seen.add(event.id);
      return "handled";
    }

    const stops = requests.map(({ relay, filter }) => {
      let stop = () => {};
      const start = () => {
        const connection = mayFollow(relay, lane) ? connectionTo(relay, lane) : null;
        if (!connection) return false;
        stop = connection.subscribe(
          {
            filter,
            live,
            overlap,
            onEvent: (event) => receive(event, relay),
            onSynced: (chunk, at, missing) => guarded(() => onSynced?.(relay, chunk, at, missing)),
            onProblem: (reason) => guarded(() => onProblem?.(relay, reason)),
          },
          done,
        );
        return true;
      };
      if (!start()) {
        if (live) refused.add(start);
        setTimeout(() => {
          guarded(() => onProblem?.(relay, "too many relays"));
          if (!live) done();
        }, 0);
      }
      return () => {
        refused.delete(start);
        stop();
      };
    });
    return () => {
      for (const stop of stops) stop();
    };
  }

  /** All relays get the same event, unless some are so late that it needs a new date. */
  function toBuilder(source: EventSource): () => NostrEvent | null {
    if (typeof source !== "function") return () => source;
    let event: NostrEvent | null = null;
    let builtAt = 0;
    return () => {
      const now = unixNow();
      if (event && Math.abs(now - builtAt) <= MAX_EVENT_AGE) return event;
      event = null;
      builtAt = now;
      guarded(() => {
        event = source();
      });
      return event;
    };
  }

  return {
    subscribe,
    publish(relays, event, { lane, urgent = false, isWanted = () => true }) {
      const build = toBuilder(event);
      return relays.map((relay) => {
        const connection = connectionTo(relay, lane);
        return connection
          ? connection.publish(() => (isWanted(relay) ? build() : null), urgent)
          : Promise.resolve({ relay, status: "failed", reason: state === "closed" ? "closed" : "too many relays" });
      });
    },
    status,
    onStatus(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    pause() {
      if (state !== "running") return;
      state = "paused";
      for (const { connection } of entries.values()) connection.pause();
    },
    resume() {
      if (state !== "paused") return;
      state = "running";
      for (const { connection } of entries.values()) connection.resume();
      for (const listener of resumeListeners) guarded(listener);
    },
    isPaused: () => state === "paused",
    onResume(listener) {
      resumeListeners.add(listener);
      return () => resumeListeners.delete(listener);
    },
    close() {
      state = "closed";
      for (const { connection } of entries.values()) connection.close();
      entries.clear();
      pacers.clear();
      statusTimer.clear();
      listeners.clear();
      resumeListeners.clear();
      refused.clear();
    },
  };
}

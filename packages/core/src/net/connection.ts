import { unixNow } from "../time";
import { bytesToHex, randomBytes, randomKeyPair, type KeyPair, type Secp } from "../secp";
import { authEvent, createAuthenticator, type Authenticator } from "./auth";
import type { FeedRequest } from "./feed";
import type { RelayLimits } from "./info";
import type { ClientMessage, RelayMessage } from "./message";
import type { Pacer } from "./pacer";
import { createPublisher, type EventBuilder, type PublishResult } from "./publisher";
import { openSocket, type RelaySocket } from "./socket";
import { createSubscriber } from "./subscriber";
import { createTimer } from "./timer";
import { backoff, clock, type Timing } from "./timing";
import type { RelayUrl } from "./url";

export type ConnectionState = "idle" | "connecting" | "connected" | "waiting" | "paused" | "closed";

export type ConnectionInfo = {
  readonly state: ConnectionState;
  readonly authenticated: boolean;
  /** True when every subscription has everything stored and is live. */
  readonly synced: boolean;
  readonly subscriptions: number;
  readonly queued: number;
  /** Those of them that the relay has not failed to take twice. */
  readonly hopeful: number;
  /** Date in milliseconds, set while waiting to reconnect. */
  readonly retryAt?: number;
  readonly lastError?: string;
  /** Seconds. */
  readonly lastContact?: number;
};

export type ConnectionOptions = {
  readonly relay: RelayUrl;
  readonly secp: Secp;
  readonly timing: Timing;
  readonly limits: RelayLimits;
  readonly eventPacer: Pacer;
  readonly requestPacer: Pacer;
  /** The only key this connection ever logs in with. Without it, reads never log in. */
  readonly inboxKey?: KeyPair;
  onChange(): void;
};

/** One socket to one relay. Opens when there is work, closes when there is none, reconnects in between. */
export type Connection = {
  subscribe(request: FeedRequest, onDone?: () => void): () => void;
  /** `build` runs right before the event is sent, and again when it has to be repeated. */
  publish(build: EventBuilder, urgent: boolean): Promise<PublishResult>;
  info(): ConnectionInfo;
  pause(): void;
  resume(): void;
  close(): void;
};

const HEARTBEAT_ID = "h";
/** A waiting connection returns this soon when the user sends something. */
const NUDGE_DELAY = 1_000;
/** Failures in a row before the relay counts as down. */
const MAX_LOSSES = 2;

export function createConnection(options: ConnectionOptions): Connection {
  const { relay, secp, timing, limits, inboxKey } = options;
  let state: ConnectionState = "idle";
  let socket: RelaySocket | undefined;
  let auth: Authenticator | undefined;
  let losses = 0;
  /** Set after a failure. Holds even when there is nothing to do in between. */
  let nextTry = 0;
  let wasHostile = false;
  let retryAt: number | undefined;
  let lastError: string | undefined;
  let lastContact: number | undefined;
  let probing = false;

  const reconnect = createTimer(connect);
  const idle = createTimer(() => {
    endSocket();
    setState("idle");
  });
  const stable = createTimer(() => {
    losses = 0;
  });
  const heartbeat = createTimer(beat);

  const send = (message: ClientMessage) => socket?.send(message);
  const isOpen = () => state === "connected";
  /** Work that can wait is refused meanwhile, so that one dead relay does not hold up the others. */
  const isDown = () => clock() < nextTry && (wasHostile || losses >= MAX_LOSSES);
  const authenticate = (done: (ok: boolean) => void) => auth?.authenticate(done);

  const publisher = createPublisher({
    relay,
    timing,
    pacer: options.eventPacer,
    maxMessageLength: limits.maxMessageLength,
    isOpen,
    send(event) {
      subscriber.sent();
      send(["EVENT", event]);
    },
    authenticate,
  });
  const subscriber = createSubscriber({
    timing,
    limits,
    pacer: options.requestPacer,
    isOpen,
    aliveAt: () => lastContact ?? 0,
    request: (id, filter) => send(["REQ", id, filter]),
    stopRequest: (id) => send(["CLOSE", id]),
    authenticate: inboxKey && authenticate,
    strike: () => socket?.strike(),
    reject: (reason) => socket?.drop(reason, true),
  });

  function setState(next: ConnectionState) {
    state = next;
    if (next !== "waiting") retryAt = undefined;
    options.onChange();
  }

  const hasWork = () => subscriber.active() > 0 || publisher.pending() > 0;

  /** Opens or closes the socket to match the work there is. */
  function update() {
    if (state === "paused" || state === "closed") return;
    if (hasWork()) {
      idle.clear();
      if (state === "idle") {
        if (isDown()) waitUntil(nextTry);
        else connect();
      }
    } else if (state === "waiting") {
      reconnect.clear();
      setState("idle");
    } else if (state !== "idle") idle.set(timing.idleClose);
    options.onChange();
  }

  function waitUntil(at: number) {
    retryAt = at;
    reconnect.set(at - clock());
    setState("waiting");
  }

  function connect() {
    reconnect.clear();
    // A throwaway key: some relays want a login before they store anything, and no real key may be tied to that.
    let sender: KeyPair | undefined;
    const key = () => inboxKey ?? (sender ??= randomKeyPair(secp));
    auth = createAuthenticator(
      timing.answerTimeout,
      (challenge) => authEvent(secp, relay, challenge, key()),
      (event) => send(["AUTH", event]),
      () => socket?.drop("no answer to the login", false),
    );
    socket = openSocket(relay, timing.connectTimeout, { opened, received, closed });
    setState("connecting");
  }

  function opened() {
    lastContact = unixNow();
    setState("connected");
    stable.set(timing.stableAfter);
    heartbeat.set(timing.heartbeat);
    // Listening first, because the answer to an event may come at once.
    subscriber.opened();
    publisher.opened();
  }

  /** A phone does not always notice a dead socket, so silence is tested with a small request. */
  function beat() {
    if (probing) return socket?.drop("no answer", false);
    probing = true;
    send(["REQ", HEARTBEAT_ID, { ids: [bytesToHex(randomBytes(32))], limit: 1 }]);
    heartbeat.set(timing.answerTimeout);
  }

  function received(message: RelayMessage) {
    lastContact = unixNow();
    if (probing) send(["CLOSE", HEARTBEAT_ID]);
    probing = false;
    heartbeat.set(timing.heartbeat);
    switch (message.type) {
      case "event":
        return subscriber.event(message.sub, message.event);
      case "eose":
        subscriber.stored(message.sub, message.hints);
        break;
      case "closed":
        subscriber.closed(message.sub, message.reason, message.waitMs);
        break;
      case "ok":
        if (!auth?.answered(message.id, message.accepted)) {
          publisher.answered(message.id, message.accepted, message.reason, message.waitMs);
        }
        break;
      case "auth":
        auth?.challenged(message.challenge);
        break;
      case "notice":
        lastError = message.text;
        break;
      case "unknown":
        return;
    }
    update();
  }

  function endSocket() {
    for (const timer of [stable, heartbeat, idle, reconnect]) timer.clear();
    probing = false;
    socket?.close();
    socket = undefined;
    auth?.stop();
    auth = undefined;
    publisher.interrupted();
    subscriber.interrupted();
  }

  function closed(reason: string, isHostile: boolean) {
    const wasOpen = isOpen();
    lastError = reason;
    state = "waiting";
    endSocket();
    wasHostile = isHostile;
    nextTry = clock() + (isHostile ? timing.hostileDelay : backoff(losses, timing));
    losses += 1;
    if (isDown()) publisher.failAll(reason);
    if (isDown() || !wasOpen) subscriber.abandon(reason);
    if (hasWork()) waitUntil(nextTry);
    else setState("idle");
  }

  /** What the user waits for does not sit out a long wait. */
  function nudge() {
    if (state !== "waiting" || retryAt === undefined) return;
    if (wasHostile) return subscriber.abandon(lastError ?? "relay not usable");
    if (retryAt - clock() > NUDGE_DELAY) waitUntil(clock() + NUDGE_DELAY);
  }

  return {
    subscribe(request, onDone) {
      const stop = subscriber.add(request, () => {
        onDone?.();
        update();
      });
      // Later, because giving up calls back, and the caller does not have the returned function yet.
      if (!request.live) setTimeout(nudge, 0);
      update();
      return () => {
        stop();
        update();
      };
    },
    publish(build, urgent) {
      if (isDown() && (wasHostile || !urgent)) {
        return Promise.resolve({ relay, status: "failed", reason: lastError ?? "relay not reachable" });
      }
      const result = publisher.add(build, urgent);
      update();
      nudge();
      return result.finally(update);
    },
    info: () => ({
      state,
      authenticated: auth?.isAuthenticated() ?? false,
      synced: state === "connected" && subscriber.isSynced(),
      subscriptions: subscriber.active(),
      queued: publisher.pending(),
      hopeful: publisher.hopeful(),
      retryAt: retryAt === undefined ? undefined : Date.now() + retryAt - clock(),
      lastError,
      lastContact,
    }),
    pause() {
      if (state === "paused" || state === "closed") return;
      endSocket();
      // The phone may come back in another network.
      losses = 0;
      setState("paused");
    },
    resume() {
      if (state !== "paused") return;
      setState("idle");
      update();
    },
    close() {
      if (state === "closed") return;
      subscriber.stop();
      endSocket();
      setState("closed");
      publisher.failAll("closed");
    },
  };
}

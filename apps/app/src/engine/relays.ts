import { effect, signal } from "@preact/signals-core";
import {
  createPool,
  DAY,
  probeRelay,
  subscribeInbox,
  subscribeWraps,
  unixNow,
  type EventSource,
  type Pool,
  type PublishOptions,
  type PublishResult,
  type RelayStatus,
  type RelayUrl,
  type WrapSubscription,
} from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { Device } from "./device/device";
import type { Intake } from "./intake";
import type { State } from "./state";

const OFFLINE_AFTER = 5000;
/** While old offers load, each batch of them brings new keys to read. */
const FOLLOW_DELAY = 2000;
const PROBE_AFTER = 30 * DAY;

/** All relay connections. Open only while the account may send. */
export function createRelays(state: State, intake: Intake, device: Device) {
  const status = signal<readonly RelayStatus[]>([]);
  const isOffline = signal(false);
  let pool: Pool | null = null;
  let stops: (() => void)[] = [];
  let wraps: WrapSubscription | null = null;
  let followTimer: ReturnType<typeof setTimeout> | undefined;
  let offlineTimer: ReturnType<typeof setTimeout> | undefined;

  function open() {
    if (pool) return;
    const { eventInterval } = state.config;
    const opened = createPool({
      secp,
      isOwnRelay: (relay) => state.trustedRelays.peek().has(relay),
      limitsOf: (relay) => state.settings.local.get("probes")?.[relay]?.limits,
      timing: eventInterval === undefined ? {} : { eventInterval },
      onError: (error) => {
        if (!(error instanceof Outdated)) console.error(error instanceof Error ? error.name : "error in a relay callback");
      },
    });
    pool = opened;
    wraps = subscribeWraps(opened, intake.sources.peek(), intake.handlers);
    const inboxes = new Map<string, () => void>();
    stops = [
      opened.onStatus(readStatus),
      effect(() => {
        void intake.sources.value;
        followTimer ??= setTimeout(follow, FOLLOW_DELAY);
      }),
      effect(() => {
        const relays = state.inboxRelays.value;
        const wanted = new Map(intake.inboxes.value.map(({ key }) => [`${key.pk} ${relays.join()}`, key]));
        for (const [id, stop] of inboxes) if (!wanted.has(id) && inboxes.delete(id)) stop();
        for (const [id, key] of wanted) if (!inboxes.has(id)) inboxes.set(id, subscribeInbox(opened, key, relays, intake.handlers));
      }),
    ];
    void probe();
  }

  function follow() {
    clearTimeout(followTimer);
    followTimer = undefined;
    wraps?.update(intake.sources.peek());
  }

  function readStatus(next: readonly RelayStatus[]) {
    status.value = next;
    const isConnected = next.some(({ state: connection }) => connection === "connected");
    if (isConnected) {
      clearTimeout(offlineTimer);
      offlineTimer = undefined;
      isOffline.value = false;
    } else if (!isOffline.peek()) {
      offlineTimer ??= setTimeout(() => {
        offlineTimer = undefined;
        isOffline.value = !pool?.isPaused();
      }, OFFLINE_AFTER);
    }
  }

  /** Learns the limits of each relay. They count from the next start. */
  async function probe() {
    const { local } = state.settings;
    const known = local.get("probes") ?? {};
    const relays = [...state.trustedRelays.peek()].filter((relay) => (known[relay]?.checkedAt ?? 0) < unixNow() - PROBE_AFTER);
    if (relays.length === 0) return;
    const probes = await Promise.all(relays.map((relay) => probeRelay(secp, relay)));
    if (!pool) return;
    const found = probes.filter(({ usable }) => usable).map(({ relay, limits, checkedAt }) => [relay, { limits, checkedAt }] as const);
    local.set("probes", { ...known, ...Object.fromEntries(found) });
  }

  return {
    status,
    isOffline,
    open,
    follow,
    pool: () => pool,
    /** Nothing is published while the pool is closed. */
    publish: (relays: readonly RelayUrl[], event: EventSource, options: PublishOptions): Promise<PublishResult>[] =>
      pool ? pool.publish(relays, event, options) : relays.map(async (relay) => ({ relay, status: "failed" as const, reason: "closed" })),
    pause() {
      intake.flush();
      pool?.pause();
    },
    resume: () => pool?.resume(),
    /** Connects again at once instead of waiting for the next try. */
    reconnect() {
      pool?.pause();
      if (device.isActive()) pool?.resume();
    },
    close() {
      for (const stop of stops) stop();
      stops = [];
      clearTimeout(followTimer);
      clearTimeout(offlineTimer);
      followTimer = offlineTimer = undefined;
      wraps?.stop();
      wraps = null;
      pool?.close();
      pool = null;
      status.value = [];
      isOffline.value = false;
    },
  };
}
export type Relays = ReturnType<typeof createRelays>;

/** Thrown while a message is built that is no longer to be sent. The pool then drops it. */
export class Outdated extends Error {}

export const wasTaken = (results: readonly PublishResult[]) => results.some(({ status }) => status === "accepted");

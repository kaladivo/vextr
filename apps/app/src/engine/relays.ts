import { computed, effect, signal } from "@preact/signals-core";
import {
  createPool,
  DAY,
  fitsMarket,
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
  /** Events that no relay has taken yet. */
  const untaken = signal(0);
  /** Something is on the way to a relay that may still take it. Those that refuse or lack what another one has get it later. */
  const isBusy = computed(
    () => untaken.value > 0 && status.value.some(({ state: connection, hopeful }) => hopeful > 0 && (connection === "connecting" || connection === "connected")),
  );
  const isPaused = signal(false);
  /** The push channels that this run is for. Null when nobody else could choose its moment. */
  const wokenFor = signal<ReadonlySet<string> | null>(null);
  /** A run in the background only reads until this device knows what my other devices changed. */
  const isOnlyReading = signal(false);
  let pool: Pool | null = null;
  let stops: (() => void)[] = [];
  let wraps: WrapSubscription | null = null;
  let followTimer: ReturnType<typeof setTimeout> | undefined;
  let offlineTimer: ReturnType<typeof setTimeout> | undefined;

  function open() {
    if (pool) return;
    readWoken();
    isPaused.value = false;
    const { eventInterval } = state.config;
    const opened = createPool({
      secp,
      isOwnRelay: (relay) => state.trustedRelays.peek().has(relay),
      limitsOf: (relay) => state.settings.local.get("probes")?.[relay]?.limits,
      timing: eventInterval === undefined ? {} : { eventInterval },
      onError: (error) => console.error(error instanceof Error ? error.name : "error in a relay callback"),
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

  function readWoken() {
    isOnlyReading.value = device.sleepsInBackground && !device.isActive();
    const channels = device.isActive() ? [] : (device.push?.woken() ?? []);
    wokenFor.value = channels.length > 0 ? new Set(channels) : null;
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

  /** Learns the limits of each relay, which count from the next start, and what an own relay is good for. */
  async function probe() {
    const { local, shared } = state.settings;
    const known = local.get("probes") ?? {};
    const relays = [...state.trustedRelays.peek()].filter((relay) => (known[relay]?.checkedAt ?? 0) < unixNow() - PROBE_AFTER);
    if (relays.length === 0) return;
    const probes = await Promise.all(relays.map((relay) => probeRelay(secp, relay)));
    if (!pool) return;
    const found = probes.filter(({ usable }) => usable).map(({ relay, limits, checkedAt }) => [relay, { limits, checkedAt }] as const);
    local.set("probes", { ...known, ...Object.fromEntries(found) });
    const usable = new Map(probes.filter((one) => one.usable).map((one) => [one.relay, one]));
    const own = state.ownRelays.peek().map((relay) => {
      const now = usable.get(relay.url);
      return now ? { ...relay, market: fitsMarket(now) } : relay;
    });
    if (own.length > 0) shared.set("relays", own);
  }

  return {
    status,
    isOffline,
    isBusy,
    isPaused,
    /**
     * Whoever wakes this phone through one of my keys could watch what it sends right then, and learn which other keys
     * are mine. So a run after a push sends only what belongs to its channel, and the rest waits for the next run or
     * for the user.
     */
    maySend: (channel?: string) =>
      !isOnlyReading.value && (wokenFor.value === null || (channel !== undefined && wokenFor.value.has(channel))),
    /** This device knows what my other devices changed. */
    isUpToDate: () => !isOnlyReading.value,
    open,
    follow,
    pool: () => pool,
    /** Nothing is published while the pool is closed. */
    publish(relays: readonly RelayUrl[], event: EventSource, options: PublishOptions): Promise<PublishResult>[] {
      if (!pool) return relays.map(async (relay) => ({ relay, status: "failed" as const, reason: "closed" }));
      const results = pool.publish(relays, event, options);
      untaken.value = untaken.peek() + 1;
      void takenByOne(results).then(() => {
        untaken.value = untaken.peek() - 1;
      });
      return results;
    },
    pause() {
      intake.flush();
      pool?.pause();
      isPaused.value = true;
    },
    /** In the background only reading, until `startSending`. */
    resume() {
      readWoken();
      device.push?.forgetWoken();
      isPaused.value = false;
      pool?.resume();
    },
    startSending() {
      isOnlyReading.value = false;
    },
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

/** Says yes as soon as one relay has it. A silent one can take two minutes to give up. */
export const takenByOne = (results: readonly Promise<PublishResult>[]) =>
  Promise.any(results.map((result) => result.then(({ status }) => status === "accepted" || Promise.reject(new Error(status))))).catch(() => false);

export const wasTaken = (results: readonly PublishResult[]) => results.some(({ status }) => status === "accepted");

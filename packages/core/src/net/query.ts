import type { NostrEvent } from "../event";
import type { Hex } from "../secp";
import type { Filter } from "./filter";
import type { Lane, Pool } from "./pool";
import type { RelayUrl } from "./url";

export type QueryResult = {
  readonly events: readonly NostrEvent[];
  /** Relays that did not give a full answer. */
  readonly problems: readonly { readonly relay: RelayUrl; readonly reason: string }[];
};

export type QueryOptions = {
  readonly lane: Lane;
  readonly relays: readonly RelayUrl[];
  readonly filter: Filter;
  readonly isKnown?: (id: Hex) => boolean;
  /** All others are dropped and not counted. */
  readonly isWanted?: (event: NostrEvent) => boolean;
  /** Stops early, so that a relay cannot fill the memory. */
  readonly maxEvents?: number;
  /** Milliseconds of silence, counted once a relay has answered, after which the others are left out. Default: wait for all. */
  readonly patience?: number;
};

/** Loads stored events once. */
export function query(pool: Pool, options: QueryOptions): Promise<QueryResult> {
  const { lane, relays, filter, isKnown, isWanted = () => true, maxEvents = 5_000, patience } = options;
  const events: NostrEvent[] = [];
  const problems: { relay: RelayUrl; reason: string }[] = [];
  const answered = new Set<RelayUrl>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      stop();
      resolve({ events, problems });
    };
    const giveUp = () => {
      const known = new Set([...answered, ...problems.map(({ relay }) => relay)]);
      for (const relay of relays) if (!known.has(relay)) problems.push({ relay, reason: "too slow" });
      finish();
    };
    const waitOn = () => {
      if (patience === undefined || answered.size === 0) return;
      clearTimeout(timer);
      timer = setTimeout(giveUp, patience);
    };
    const stop = pool.subscribe({
      lane,
      isKnown,
      live: false,
      requests: relays.map((relay) => ({ relay, filter })),
      onEvent(event, relay) {
        waitOn();
        if (events.length >= maxEvents || !isWanted(event)) return;
        events.push(event);
        if (events.length < maxEvents) return;
        problems.push({ relay, reason: "too many events" });
        finish();
      },
      onSynced(relay) {
        answered.add(relay);
        waitOn();
      },
      onProblem: (relay, reason) => problems.push({ relay, reason }),
      onDone: finish,
    });
  });
}

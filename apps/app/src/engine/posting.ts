import { batch, computed, effect, signal } from "@preact/signals-core";
import {
  currentEpoch,
  DAY,
  doneKey,
  isAhead,
  isRenewalDue,
  jobWrap,
  needsNewGeneration,
  planPosting,
  randomBelow,
  redateOffer,
  reviseOffer,
  startEpoch,
  targetsFor,
  unixNow,
  type Audience,
  type Hex,
  type Job,
  type Offer,
  type OwnOffer,
  type Recipient,
} from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import { sorted } from "@/model/list";
import { readMarks, writeMarks } from "./marks";
import type { OffersState } from "./offersState";
import { createLoop, groups, remember } from "./reactive";
import type { Photos } from "./photos";
import type { Relays } from "./relays";
import type { State } from "./state";
import { rowId, type RowOf, type StoredTarget } from "./storage/tables";

/** Marks of what was sent are written this often. After a crash, the messages of this time go out a second time. */
const SAVE_EVERY = 3000;
const RETRY = 15_000;
const SHOW_EVERY = 500;
/** Pointers go out again after 21 days, and then they count as a new batch. */
const BATCH_LIFETIME = 20 * DAY;

export type Progress = {
  readonly sent: number;
  readonly total: number;
  /** Relays that did not take everything. */
  readonly missing: readonly string[];
  /** Something is on the way. */
  readonly isWaiting: boolean;
  /** When the last message was taken. */
  readonly at: number;
};

type Taken = { readonly key: string; readonly job: Job; readonly relay: string; readonly at: number };

/** Brings every offer of mine to everyone who should see it: what should be there, minus what is there. */
export function createPosting(state: State, { mine }: OffersState, relays: Relays, photos: Photos, isActive: () => boolean) {
  const { tables, offerRelays, postingNetwork, epoch, minute, trusted, keys, friends } = state;
  /** Two devices post at the same time, so each one keeps its own marks. */
  const device = rowId(crypto.getRandomValues(new Uint8Array(16)).join());

  /** The newest last. */
  const batches = groups(() => sorted(tables.batch.rows().values(), (a, b) => a.at - b.at), ({ generationId }) => generationId);
  const receipts = groups(() => tables.receipt.rows().values(), (receipt) => receipt.batch);
  const recipients = (generationId: Hex): Recipient[] =>
    (batches.value.get(generationId) ?? []).flatMap(({ targets }) => targets.map(([type, pubkey, owner]) => ({ type, pubkey, owner: owner ?? pubkey })));

  /** Taken by a relay, but not written yet. */
  const taken = new Map<string, Taken>();
  /** Not worth another try before the next start. */
  const refused = new Map<string, number>();
  const inFlight = new Set<string>();
  /** Goes up whenever something was sent, for the progress on the screen. */
  const progress = signal(0);
  const silent = signal<ReadonlySet<string>>(new Set());

  const stored = computed(() => {
    const done = new Map<string, number>();
    for (const { key, at } of tables.posted.rows().values()) done.set(key, at);
    for (const [generationId, all] of batches.value) {
      for (const { id, targets, at } of all) {
        for (const { relay, marks } of receipts.value.get(id) ?? []) {
          for (const index of readMarks(marks)) if (targets[index]) done.set(pointerKey(generationId, targets[index][1], relay), at);
        }
      }
    }
    return done;
  });

  function doneNow(): ReadonlyMap<string, number> {
    const done = new Map(stored.value);
    for (const [key, { at }] of taken) done.set(key, at);
    return done;
  }

  const plan = (done: ReadonlyMap<string, number>) => planPosting([...mine.value.values()].map(withTrustedRelays), postingNetwork.value, done, unixNow());
  const withTrustedRelays = (own: OwnOffer): OwnOffer => ({
    ...own,
    generations: own.generations.map((generation) => ({ ...generation, relays: trusted(generation.relays) })),
  });

  /** Everybody who lost access to an offer gets no later version of it. */
  const isOutdated = (own: OwnOffer, done: ReadonlyMap<string, number>) =>
    needsNewGeneration(own, postingNetwork.value, offerRelays.value, recipients(currentEpoch(own.generations)?.id ?? ""), done);

  function startGenerations(done: ReadonlyMap<string, number>) {
    for (const own of mine.value.values()) if (own.offer.expiresAt > unixNow() && isOutdated(own, done)) startGeneration(own);
  }

  /** The keys that an offer goes to now. Remembered, because each of thousands of waiting pointers asks. */
  const reached = computed(() => {
    const network = postingNetwork.value;
    return remember(({ audience }: OwnOffer) => new Set(targetsFor(audience, network).map(({ pubkey }) => pubkey)));
  });

  function startGeneration({ offer, generations }: OwnOffer) {
    const { id, time, relays: named } = startEpoch(generations, offerRelays.value, unixNow());
    tables.generation.put(rowId(id), { offerId: offer.id, generationId: id, time, relays: named });
  }

  const recentRecipients = (generationId: Hex) => {
    const recent = (batches.value.get(generationId) ?? []).filter(({ at }) => at > unixNow() - BATCH_LIFETIME);
    return new Set(recent.flatMap(({ targets }) => targets.map(([, pubkey]) => pubkey)));
  };

  /** On the disk before anything is sent, or a crash would leave people with a key that nobody remembers. */
  async function record(jobs: readonly Job[]): Promise<boolean> {
    const added = new Map<Hex, { readonly offerId: Hex; readonly targets: StoredTarget[] }>();
    const known = new Map<Hex, ReadonlySet<Hex>>();
    for (const job of jobs) {
      if (job.type !== "pointer") continue;
      const { id } = job.generation;
      if (!known.has(id)) known.set(id, recentRecipients(id));
      if (known.get(id)?.has(job.target.pubkey)) continue;
      const { type, pubkey, owner } = job.target;
      const entry = added.get(id) ?? { offerId: job.offer.id, targets: [] };
      entry.targets.push(owner === pubkey ? [type, pubkey] : [type, pubkey, owner]);
      added.set(id, entry);
    }
    const at = unixNow();
    batch(() => {
      for (const [generationId, { offerId, targets }] of added) {
        const [first] = targets;
        tables.batch.put(rowId(generationId, first?.[1] ?? "", String(at), device), { offerId, generationId, at, targets });
      }
    });
    return state.requiredDatabase().saved();
  }

  const loop = createLoop(async () => {
    if (!relays.pool() || !epoch.value) return true;
    const done = doneNow();
    if (relays.maySend()) batch(() => startGenerations(done));
    const isWaiting = (key: string) => inFlight.has(key) || refused.has(key);
    /** A second time only while the user is here, like a renewal. */
    const mayGo = (key: string) => !isWaiting(key) && (isActive() || !done.has(key));
    const jobs = plan(done).filter(maySend).flatMap((job) => {
      const left = job.relays.filter((relay) => mayGo(doneKey(job, relay)));
      return left.length > 0 ? [{ ...job, relays: left }] : [];
    });
    if (jobs.length === 0) return true;
    if (!(await record(jobs))) return false;
    for (const job of jobs) send(job);
    return true;
  }, { delay: 100 });

  /** After a push only my offers for friends who know the key that it was for. */
  function maySend(job: Job): boolean {
    if (relays.maySend()) return true;
    return job.type === "pointer" && friends.peek().some(({ peer, own }) => peer === job.target.owner && relays.maySend(keys.discovery(own).pk));
  }

  function send(job: Job) {
    const wrap = () => jobWrap(secp, state.requiredRoot(), job, unixNow());
    const before = stored.peek();
    /** Not when the offer has changed, or when another device of mine was faster. */
    const isWanted = (relay: string) => maySend(job) && isCurrent(job) && stored.peek().get(doneKey(job, relay)) === before.get(doneKey(job, relay));
    // The text goes first, so that nobody holds a pointer to nothing.
    const results = relays.publish(job.relays, wrap, { lane: "market", urgent: job.type === "body", isWanted });
    for (const [i, relay] of job.relays.entries()) {
      const key = doneKey(job, relay);
      inFlight.add(key);
      void results[i]?.then(({ status }) => finish({ key, job, relay, at: unixNow() }, status, isWanted(relay)));
    }
  }

  function finish(result: Taken, status: "accepted" | "rejected" | "failed", isWanted: boolean) {
    inFlight.delete(result.key);
    if (status === "accepted") taken.set(result.key, result);
    if (status === "rejected" && isWanted) refused.set(result.key, result.at);
    if (status === "accepted") setSilent(result.relay, false);
    if (status === "failed" && isWanted) setSilent(result.relay, true);
    progressTimer ??= setTimeout(showProgress, SHOW_EVERY);
    if (taken.size > 0) saveTimer ??= setTimeout(save, SAVE_EVERY);
    // The end of an old text waits for the new pointers.
    if (inFlight.size === 0) {
      save();
      setTimeout(loop.wake, status === "failed" ? RETRY : 0);
    }
  }

  let progressTimer: ReturnType<typeof setTimeout> | undefined;
  function showProgress() {
    progressTimer = undefined;
    progress.value = progress.peek() + 1;
  }

  function setSilent(relay: string, isSilent: boolean) {
    if (silent.peek().has(relay) === isSilent) return;
    const next = new Set(silent.peek());
    if (isSilent) next.add(relay);
    else next.delete(relay);
    silent.value = next;
  }

  /** The user may have changed the offer, or removed somebody, while a message waited for its turn. */
  function isCurrent({ offer, generation, ...job }: Job): boolean {
    const own = mine.peek().get(offer.id);
    if (!own || !relays.pool()) return false;
    if (job.type === "replaced") return true;
    if (currentEpoch(own.generations)?.id !== generation.id) return false;
    if (job.type === "pointer") return own.offer.status === "active" && reached.peek()(own).has(job.target.pubkey);
    return own.offer.revision === offer.revision && own.offer.editedAt === offer.editedAt && !isOutdated(own, doneNow());
  }

  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    const writing = [...taken.values()];
    if (writing.length === 0 || !state.database.peek()) return;
    const places = new Map<string, { readonly batch: RowOf<"batch">; readonly index: number }>();
    for (const generationId of new Set(writing.map(({ job }) => job.generation.id))) {
      for (const row of batches.value.get(generationId) ?? []) {
        row.targets.forEach(([, pubkey], index) => places.set(`${generationId} ${pubkey}`, { batch: row, index }));
      }
    }
    const marks = new Map<string, { readonly batch: string; readonly relay: string; readonly indexes: number[] }>();
    batch(() => {
      for (const { key, job, relay, at } of writing) {
        taken.delete(key);
        const place = job.type === "pointer" ? places.get(`${job.generation.id} ${job.target.pubkey}`) : undefined;
        if (!place) {
          tables.posted.put(rowId(key), { key, offerId: job.offer.id, at });
          continue;
        }
        const id = rowId(place.batch.id, relay, device);
        const entry = marks.get(id) ?? { batch: place.batch.id, relay, indexes: [] };
        entry.indexes.push(place.index);
        marks.set(id, entry);
      }
      for (const [id, { indexes, ...receipt }] of marks) {
        tables.receipt.put(id, { ...receipt, marks: writeMarks([...readMarks(tables.receipt.get(id)?.marks ?? ""), ...indexes]) });
      }
    });
  }

  /** A new version of an offer of mine. Older ones are of no use any more. */
  function store(offer: Offer, audience: Audience) {
    batch(() => {
      for (const row of tables.offer.rows().values()) if (row.offerId === offer.id) tables.offer.remove(row.id);
      tables.offer.put(rowId(offer.id, String(offer.revision), device, String(offer.editedAt)), { offerId: offer.id, offer, audience });
    });
  }

  function revise(id: Hex, changes: Partial<Pick<Offer, "status">>, at = unixNow()) {
    const own = mine.peek().get(id);
    if (!own || own.offer.status === "ended") return;
    store(reviseOffer(own.offer, changes, at), own.audience);
    if (changes.status === "ended") photos.discard(own.offer.images);
    loop.wake();
  }

  /** How far the current version got: `sent` of `total` messages, and the relays that did not take theirs. */
  function progressOf(own: OwnOffer): Progress {
    void progress.value;
    const generation = currentEpoch(own.generations);
    if (!generation) return { sent: 0, total: 0, missing: [], isWaiting: true, at: 0 };
    const done = doneNow();
    // Nothing is done yet in an empty map, so the plan holds everything there is to send.
    const all = planPosting([{ ...withTrustedRelays(own), generations: [{ ...generation, relays: trusted(generation.relays) }] }], postingNetwork.value, new Map(), minute.value);
    const messages = all.flatMap((job) => job.relays.map((relay) => ({ relay, key: doneKey(job, relay) })));
    const left = messages.filter(({ key }) => !done.has(key));
    return {
      sent: messages.length - left.length,
      total: messages.length,
      missing: [...new Set(left.map(({ relay }) => relay))],
      isWaiting: left.some(({ key }) => inFlight.has(key)),
      at: messages.reduce((last, { key }) => Math.max(last, done.get(key) ?? 0), 0),
    };
  }

  return {
    silent,
    progressOf,
    store,
    revise,
    wake: loop.wake,
    save,
    start: () =>
      effect(() => {
        void [mine.value, postingNetwork.value, offerRelays.value, stored.value, epoch.value, relays.maySend(), state.database.value?.health.value];
        loop.wake();
      }),
    /** Offers and their pointers, once somebody has the app open. */
    renew() {
      for (const { offer } of mine.peek().values()) if (isRenewalDue(offer, unixNow())) revise(offer.id, {}, inLastDay());
      loop.wake();
    },
    /** For a clock that is right again. The new generation is there because readers refused the pointers, too. */
    redate() {
      batch(() => {
        for (const own of mine.peek().values()) {
          if (!isAhead(own.offer, unixNow())) continue;
          store(redateOffer(own.offer, inLastDay()), own.audience);
          startGeneration(own);
        }
      });
    },
    stop() {
      loop.stop();
      save();
      clearTimeout(saveTimer);
      saveTimer = undefined;
      for (const memory of [taken, refused, inFlight]) memory.clear();
    },
  };
}
export type Posting = ReturnType<typeof createPosting>;

/** When several offers change at once, the same second in all of them would show that one person wrote them. */
export const inLastDay = () => unixNow() - randomBelow(DAY);

const pointerKey = (generationId: Hex, pubkey: Hex, relay: string) => `${generationId}/${pubkey}/${relay}`;

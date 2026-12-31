import { unixNow } from "../time";
import type { NostrEvent } from "../event";
import { matchesFilter, type Filter } from "./filter";
import type { RelayLimits } from "./info";
import type { Pacer } from "./pacer";
import { classifyReason } from "./reason";
import { addToPage, isCrowded, nextPage, pageSize, startPage } from "./sync";
import { createTimer } from "./timer";
import { backoff, clock, type Timing } from "./timing";

export type FeedRequest = {
  readonly filter: Filter;
  /** False: load what is stored, then end. */
  readonly live: boolean;
  /** How far behind the last contact a reconnect starts, in seconds. */
  readonly overlap: number;
  onEvent(event: NostrEvent): EventResult;
  /** Everything stored up to `at` was handled for these keys, except what is older than `missingBefore`. */
  onSynced(filter: Filter, at: number, missingBefore: number | null): void;
  onProblem(reason: string): void;
};

/** `forged`: it must not exist, for example because its signature is wrong. `lost`: the app could not store it. */
export type EventResult = "handled" | "forged" | "lost";

/** What a feed needs from the connection. */
export type FeedLink = {
  readonly timing: Timing;
  readonly pacer: Pacer;
  readonly limits: RelayLimits;
  /** When the relay last said anything, in seconds. */
  aliveAt(): number;
  request(id: string, filter: Filter): void;
  stopRequest(id: string): void;
  /** Missing when this connection has no key to log in with. */
  readonly authenticate?: (done: (ok: boolean) => void) => void;
  strike(): void;
  reject(reason: string): void;
};

export type FeedHost = {
  newId(): string;
  /** The state changed, so another feed may start. */
  changed(): void;
  /** Only for a feed that is not live: it has finished or given up. */
  ended(): void;
};

/** `paused`: it waits for its turn to load the next page. Its first request stays open. */
export type FeedState = "waiting" | "loading" | "paused" | "synced" | "ended";

/** One filter on one relay: loads what is stored page by page, then stays live and survives reconnects. */
export type Feed = {
  readonly live: boolean;
  state(): FeedState;
  /** While waiting: when it may start, by `clock`. */
  startAt(): number;
  /** Loaded since it started. */
  pages(): number;
  owns(id: string): boolean;
  /** Begins, or loads the next page. */
  start(): void;
  event(id: string, event: NostrEvent): void;
  stored(id: string, hints: readonly string[]): void;
  closed(reason: string, waitMs?: number): void;
  interrupted(): void;
  /** The relay will not be back soon. Ends a feed that is not live. */
  abandon(reason: string): void;
  /** Other subscriptions hold all places for good. */
  crowdedOut(): void;
  stop(): void;
};

const MAX_PAGES = 200;
const MAX_TRIES = 3;

export function createFeed(request: FeedRequest, link: FeedLink, host: FeedHost): Feed {
  const { filter, live, overlap } = request;
  const { since: _, until: __, ...anyTime } = filter;
  const limit = pageSize(link.limits);
  let state: FeedState = "waiting";
  let startAt = 0;
  let attempts = 0;
  let triedLogin = false;
  let startedAt = 0;
  let syncedAt: number | undefined;
  let stableAt = 0;
  let mainId: string | undefined;
  let pageId: string | undefined;
  /** The request whose stored events are still coming. */
  let loadingId: string | undefined;
  let page = startPage(filter);
  let pages = 0;
  let queued: Filter | undefined;
  /** The next page while paused. */
  let older: Filter | undefined;
  /** What was loaded before the connection broke. The second pass skips it. */
  let loaded: { readonly from: number; readonly to: number } | undefined;
  let wasCrowdedOut = false;
  const timer = createTimer(() => (queued ? ask(queued) : retry("no answer")));

  /** The first request stays open and turns live. Older pages use a second one beside it. */
  function ask(next: Filter) {
    const delay = link.pacer.delay();
    queued = delay > 0 ? next : undefined;
    if (queued) return timer.set(delay);
    link.pacer.take();
    page = startPage(next);
    const id = host.newId();
    if (mainId === undefined) mainId = id;
    else pageId = id;
    loadingId = id;
    link.request(id, next);
    timer.set(link.timing.answerTimeout);
  }

  function start() {
    state = "loading";
    if (older) {
      const next = older;
      older = undefined;
      return ask(next);
    }
    attempts += 1;
    pages = 0;
    startedAt = unixNow();
    const since = syncedAt === undefined ? filter.since : Math.max(filter.since ?? 0, syncedAt - overlap);
    ask({ ...filter, since, limit });
  }

  function closeRequests() {
    keepLoaded();
    timer.clear();
    queued = older = undefined;
    if (mainId !== undefined) link.stopRequest(mainId);
    if (pageId !== undefined) link.stopRequest(pageId);
    mainId = pageId = loadingId = undefined;
  }

  /** New events may have been dated up to `overlap` back, so that much is read again. */
  function keepLoaded() {
    if (state !== "loading" && state !== "paused") return;
    const from = (older ?? queued ?? page.filter).until;
    if (from === undefined || (loaded && from > loaded.to)) return;
    loaded = { from, to: startedAt - overlap };
  }

  const skipLoaded = (next: Filter | null) =>
    next?.until !== undefined && loaded && next.until <= loaded.to && next.until > loaded.from ? { ...next, until: loaded.from } : next;

  function leaveSynced() {
    if (state !== "synced") return;
    if (clock() > stableAt) attempts = 0;
    if (syncedAt === undefined) return;
    syncedAt = Math.max(syncedAt, link.aliveAt());
    request.onSynced(filter, syncedAt, null);
  }

  function retry(reason: string, delay?: number) {
    leaveSynced();
    reload(reason, delay);
  }

  /** Starts again from the last known position, so nothing that came since then is skipped. */
  function reload(reason: string, delay = backoff(attempts - 1, link.timing)) {
    closeRequests();
    if (attempts >= MAX_TRIES && !live) return fail(reason);
    if (attempts === MAX_TRIES) request.onProblem(reason);
    waitFor(delay);
  }

  function waitFor(delay: number) {
    state = "waiting";
    startAt = clock() + delay;
    host.changed();
  }

  /** A live feed asks again after a long time. A refusal may end, and nobody would restart the feed. */
  function fail(reason: string) {
    leaveSynced();
    closeRequests();
    request.onProblem(reason);
    if (live) {
      attempts = 0;
      triedLogin = false;
      return waitFor(link.timing.hostileDelay);
    }
    state = "ended";
    host.ended();
    host.changed();
  }

  function login(reason: string) {
    if (!link.authenticate || triedLogin) return fail(reason);
    triedLogin = true;
    leaveSynced();
    closeRequests();
    state = "loading";
    link.authenticate((ok) => {
      if (state !== "loading") return;
      if (ok) start();
      else fail(reason);
    });
  }

  function finishLoading(missingBefore: number | null) {
    timer.clear();
    syncedAt = startedAt;
    loaded = undefined;
    if (missingBefore !== null) request.onProblem("too many events");
    request.onSynced(filter, startedAt, missingBefore);
    if (live) {
      state = "synced";
      stableAt = clock() + link.timing.stableAfter;
    } else {
      closeRequests();
      state = "ended";
      host.ended();
    }
    host.changed();
  }

  return {
    live,
    state: () => state,
    startAt: () => startAt,
    pages: () => pages,
    owns: (id) => id === mainId || id === pageId,
    start,
    event(id, event) {
      const isPage = id === loadingId;
      if (!matchesFilter(isPage ? page.filter : anyTime, event)) return link.strike();
      if (isPage) {
        addToPage(page, event);
        if (page.count > limit * 2 + 50) return link.reject("sent more than asked for");
        timer.set(link.timing.answerTimeout);
      }
      const result = request.onEvent(event);
      if (result === "forged") link.strike();
      if (result === "lost" && state !== "waiting" && state !== "ended") reload("the app could not store an event");
    },
    stored(id, hints) {
      if (id !== loadingId) return;
      loadingId = undefined;
      if (hints.includes("auth") && link.authenticate && !triedLogin) return login("auth-required");
      if (pageId !== undefined) link.stopRequest(pageId);
      pageId = undefined;
      pages += 1;
      if (isCrowded(page)) request.onProblem("too many events in one second");
      const next = skipLoaded(nextPage(page, hints, link.limits));
      if (!next || pages >= MAX_PAGES) return finishLoading(next?.until ?? null);
      timer.clear();
      older = next;
      state = "paused";
      host.changed();
    },
    closed(reason, waitMs) {
      switch (classifyReason(reason)) {
        case "auth":
          return login(reason);
        case "rate":
          link.pacer.pause(waitMs ?? backoff(attempts - 1, link.timing));
          return retry(reason, 0);
        case "permanent":
          return fail(reason);
        default:
          return retry(reason);
      }
    },
    interrupted() {
      if (state === "ended") return;
      if (state === "waiting") attempts += 1;
      leaveSynced();
      closeRequests();
      triedLogin = false;
      if (!live && attempts >= MAX_TRIES) return fail("relay not reachable");
      state = "waiting";
      startAt = 0;
    },
    abandon(reason) {
      if (!live && state !== "ended") fail(reason);
    },
    crowdedOut() {
      if (wasCrowdedOut) return;
      wasCrowdedOut = true;
      request.onProblem("too many keys for this relay");
    },
    stop() {
      if (state === "ended") return;
      leaveSynced();
      closeRequests();
      state = "ended";
    },
  };
}

import type { NostrEvent } from "../event";
import { createFeed, type Feed, type FeedLink, type FeedRequest, type FeedState } from "./feed";
import { sorted } from "../sorted";
import { countValues, splitFilter } from "./filter";
import { createTimer } from "./timer";
import { clock } from "./timing";

export type SubscriberLink = FeedLink & { isOpen(): boolean };

export type Subscriber = {
  /** `onDone` runs when nothing is left to wait for. Returns a function that ends the subscription. */
  add(request: FeedRequest, onDone?: () => void): () => void;
  /** Subscriptions that need a connection. */
  active(): number;
  isSynced(): boolean;
  opened(): void;
  interrupted(): void;
  /** The relay will not be back soon. Ends what only loads stored events. */
  abandon(reason: string): void;
  event(id: string, event: NostrEvent): void;
  /** This connection sent an event. When its key is read here as well, the relay sends it back. */
  sent(): void;
  stored(id: string, hints: readonly string[]): void;
  closed(id: string, reason: string, waitMs?: number): void;
  stop(): void;
};

/** More only for somebody who follows so many keys that the relay's subscriptions would not be enough. */
const KEYS = 200;
/** Filters of one request, until each has as many keys as fit into a message. */
const FILTERS = 3;
/** A tag value of 64 characters with its quotes and comma. */
const KEY_LENGTH = 67;
const FRAME_OVERHEAD = 300;
/** Feeds that load stored events at the same time. Bounds what a relay may send at once. They take turns after each page. */
const MAX_LOADING = 2;
/** The connection's own heartbeat needs a subscription too. */
const HEARTBEAT = 1;
const MAX_LIVE_PER_MINUTE = 3000;

export function createSubscriber(link: SubscriberLink): Subscriber {
  const { maxSubscriptions, maxMessageLength } = link.limits;
  const maxOpen = Math.max(1, maxSubscriptions - MAX_LOADING - HEARTBEAT);
  /** A live feed never ends, so one place stays free for those that do. */
  const maxLive = Math.max(1, maxOpen - 1);
  const maxKeys = Math.max(1, Math.floor((maxMessageLength - FRAME_OVERHEAD) / KEY_LENGTH));
  const feeds = new Set<Feed>();
  let nextId = 0;
  let minuteEnds = 0;
  let liveEvents = 0;
  const timer = createTimer(pump);

  /** Lets one feed load if the limits allow, and comes back when the next one is due. */
  function pump() {
    timer.clear();
    if (!link.isOpen()) return;
    const now = clock();
    const waiting = inState("waiting");
    const loading = inState("loading").length;
    const synced = inState("synced").length;
    const paused = inState("paused");
    const open = loading + synced + paused.length;
    const due = waiting.filter((feed) => feed.startAt() <= now);
    // The one with the fewest pages, or what was just added would wait for somebody's whole history.
    const [next] = loading >= MAX_LOADING ? [] : sorted([...due.filter((feed) => open < (feed.live ? maxLive : maxOpen)), ...paused], (a, b) => a.pages() - b.pages());
    if (next) {
      next.start();
      return timer.set(0);
    }
    if (synced >= maxLive) for (const feed of due) if (feed.live) feed.crowdedOut();
    const startTimes = waiting.map((feed) => feed.startAt()).filter((at) => at > now);
    if (startTimes.length > 0) timer.set(startTimes.reduce((a, b) => Math.min(a, b)) - now);
  }

  function isLiveFlood(): boolean {
    const now = clock();
    if (now > minuteEnds) {
      minuteEnds = now + 60_000;
      liveEvents = 0;
    }
    liveEvents += 1;
    return liveEvents > MAX_LIVE_PER_MINUTE;
  }

  /** A copy, because a callback may subscribe again while we go through the list. */
  const current = () => [...feeds];
  const inState = (state: FeedState) => current().filter((feed) => feed.state() === state);
  const find = (id: string) => [...feeds].find((feed) => feed.owns(id));

  return {
    add(request, onDone) {
      const keys = Math.max(KEYS, Math.ceil(countValues(request.filter) / FILTERS));
      const filters = splitFilter(request.filter, Math.min(maxKeys, keys));
      let left = filters.length;
      const chunks = filters.map((filter) => {
        const feed: Feed = createFeed({ ...request, filter }, link, {
          newId: () => `s${nextId++}`,
          changed: () => timer.set(0),
          ended() {
            feeds.delete(feed);
            left -= 1;
            if (left === 0) onDone?.();
          },
        });
        feeds.add(feed);
        return feed;
      });
      if (chunks.length === 0 && onDone) setTimeout(onDone, 0);
      timer.set(0);
      return () => {
        for (const feed of chunks) {
          feed.stop();
          feeds.delete(feed);
        }
        timer.set(0);
      };
    },
    active: () => feeds.size,
    isSynced: () => [...feeds].every((feed) => feed.state() === "synced"),
    opened: pump,
    interrupted() {
      timer.clear();
      for (const feed of current()) feed.interrupted();
    },
    abandon(reason) {
      for (const feed of current()) feed.abandon(reason);
    },
    event(id, event) {
      const feed = find(id);
      if (!feed) return;
      if (feed.state() === "synced" && isLiveFlood()) return link.reject("sent too many events");
      feed.event(id, event);
    },
    sent() {
      liveEvents -= 1;
    },
    stored: (id, hints) => find(id)?.stored(id, hints),
    closed: (id, reason, waitMs) => find(id)?.closed(reason, waitMs),
    stop() {
      timer.clear();
      for (const feed of feeds) feed.stop();
      feeds.clear();
    },
  };
}

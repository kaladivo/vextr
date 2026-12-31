import { computed, effect, type ReadonlySignal } from "@preact/signals-core";
import { useSyncExternalStore } from "react";

/** The value of a signal for a component. */
export function useValue<T>(value: ReadonlySignal<T>): T {
  // Not `value.value`: the React compiler would keep reading the signal before this one while both hold the same value.
  const read = () => value.peek();
  return useSyncExternalStore((listener) => value.subscribe(listener), read, read);
}

/**
 * A computed value whose parts keep their objects while nothing in them changes, however they were computed. Components
 * draw again only for what is really new.
 */
export function view<T>(compute: () => T): ReadonlySignal<T> {
  let last: T | undefined;
  return computed(() => (last = share(last, compute())));
}

/** Waits until `check` is true, but not longer than `timeout` milliseconds. Says whether it became true. */
export async function until(check: () => boolean, timeout: number): Promise<boolean> {
  let answer: (isTrue: boolean) => void = () => {};
  const answered = new Promise<boolean>((resolve) => {
    answer = resolve;
  });
  const timer = setTimeout(() => answer(false), timeout);
  const stop = effect(() => {
    if (check()) answer(true);
  });
  const isTrue = await answered;
  clearTimeout(timer);
  stop();
  return isTrue;
}

const MAX_VIEWS = 100;

/** One view for each combination of arguments. Those that were not used for long are dropped. */
export function viewOf<Args extends readonly unknown[], T>(compute: (...args: Args) => T): (...args: Args) => ReadonlySignal<T> {
  const views = new Map<string, ReadonlySignal<T>>();
  return (...args) => {
    const key = JSON.stringify(args);
    const known = views.get(key) ?? view(() => compute(...args));
    views.delete(key);
    views.set(key, known);
    const [oldest] = views.keys();
    if (views.size > MAX_VIEWS && oldest !== undefined) views.delete(oldest);
    return known;
  };
}

/** `next`, with every equal part taken from `previous`. Only plain objects, arrays, and simple values. */
export function share<T>(previous: unknown, next: T): T {
  if (Object.is(previous, next)) return next;
  if (Array.isArray(previous) && Array.isArray(next)) {
    const shared = next.map((item, i) => share(previous[i], item));
    return isSameList(previous, shared) ? (previous as T) : (shared as T);
  }
  if (!isPlain(previous) || !isPlain(next)) return next;
  const entries = Object.entries(next).map(([key, value]) => [key, share(previous[key], value)] as const);
  const isSame = entries.length === Object.keys(previous).length && entries.every(([key, value]) => key in previous && Object.is(previous[key], value));
  return isSame ? (previous as T) : (Object.fromEntries(entries) as T);
}

const isSameList = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((item, i) => Object.is(item, b[i]));

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;

/** Lists by key. A list keeps its object while it has the same items. */
export function groups<Item>(items: () => Iterable<Item>, keyOf: (item: Item) => string): ReadonlySignal<ReadonlyMap<string, readonly Item[]>> {
  let last: ReadonlyMap<string, readonly Item[]> = new Map();
  return computed(() => {
    const next = new Map<string, Item[]>();
    for (const item of items()) {
      const key = keyOf(item);
      const list = next.get(key);
      if (list) list.push(item);
      else next.set(key, [item]);
    }
    last = new Map([...next].map(([key, list]) => {
      const before = last.get(key);
      return [key, before && isSameList(before, list) ? before : list] as const;
    }));
    return last;
  });
}

/** Remembers a result for as long as the object it was made from exists. Made for table rows, which are never changed. */
export function remember<Source extends object, Result>(make: (source: Source) => Result): (source: Source) => Result {
  const results = new WeakMap<Source, Result>();
  return (source) => {
    const known = results.get(source);
    if (known !== undefined) return known;
    const result = make(source);
    results.set(source, result);
    return result;
  };
}

export type Loop = {
  /** Runs soon. Many calls make one run, and never two at the same time. */
  wake(): void;
  /** Until the next `wake`. */
  stop(): void;
};

const MAX_WAIT = 300_000;

/** Work that is done when `run` returns true. After a false or an error it tries again, later each time. */
export function createLoop(run: () => Promise<boolean>, { delay = 0, retry = 2000 }: { delay?: number; retry?: number } = {}): Loop {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isRunning = false;
  /** Woken while it ran. */
  let again = false;
  let isStopped = false;
  let failures = 0;

  async function start() {
    isRunning = true;
    again = false;
    const isDone = await run().catch(() => false);
    isRunning = false;
    failures = isDone ? 0 : failures + 1;
    if (isStopped) return;
    if (again) schedule(delay);
    else if (!isDone) schedule(Math.min(MAX_WAIT, retry * 2 ** (failures - 1)));
  }

  function schedule(milliseconds: number) {
    clearTimeout(timer);
    timer = setTimeout(start, milliseconds);
  }

  return {
    wake() {
      isStopped = false;
      if (isRunning) again = true;
      else schedule(delay);
    },
    stop() {
      isStopped = true;
      clearTimeout(timer);
    },
  };
}

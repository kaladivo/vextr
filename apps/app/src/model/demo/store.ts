import { useSyncExternalStore } from "react";
import type { DemoState } from "./state";

let state: DemoState | undefined;
let speed = 1;
const listeners = new Set<() => void>();
const timers = new Set<ReturnType<typeof setTimeout>>();

export function getState(): DemoState {
  if (!state) throw new Error("No scenario is loaded");
  return state;
}

function setState(next: DemoState) {
  state = next;
  for (const listener of listeners) listener();
}

/** `pace` 0 makes everything that takes time happen at once, for tests. */
export function start(first: DemoState, pace = 1) {
  for (const timer of timers) clearTimeout(timer);
  timers.clear();
  speed = pace;
  setState(first);
}

export function update(change: Partial<DemoState> | ((state: DemoState) => Partial<DemoState>)) {
  const current = getState();
  setState({ ...current, ...(typeof change === "function" ? change(current) : change) });
}

/** What the network and other people do. Nothing of it reaches the next scenario. */
export function later(milliseconds: number, happen: () => void) {
  const timer = setTimeout(() => {
    timers.delete(timer);
    happen();
  }, milliseconds * speed);
  timers.add(timer);
}

export const isIdle = () => timers.size === 0;

export function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => later(milliseconds, resolve));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** By state, view and arguments. */
const cache = new WeakMap<DemoState, Map<unknown, Map<string, unknown>>>();

/** Reads a view of the state. The same state and arguments give the same object, which React needs. */
export function useDemo<Args extends readonly unknown[], T>(view: (state: DemoState, ...args: Args) => T, ...args: Args): T {
  const read = () => {
    const current = getState();
    const views = cache.get(current) ?? new Map<unknown, Map<string, unknown>>();
    const results = views.get(view) ?? new Map<string, unknown>();
    const key = JSON.stringify(args);
    if (!results.has(key)) results.set(key, view(current, ...args));
    cache.set(current, views.set(view, results));
    return results.get(key) as T;
  };
  return useSyncExternalStore(subscribe, read, read);
}

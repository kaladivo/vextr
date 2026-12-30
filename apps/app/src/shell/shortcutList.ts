import { useSyncExternalStore } from "react";

let isOpen = false;
const listeners = new Set<() => void>();

const turn = (open: boolean) => () => {
  isOpen = open;
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The list of shortcuts stands over any page. The question mark opens it, and a row in Help. */
export const openShortcuts = turn(true);
export const closeShortcuts = turn(false);
export const useShortcutsOpen = () => useSyncExternalStore(subscribe, () => isOpen);

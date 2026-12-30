import { useSyncExternalStore } from "react";

const NAME = "vextr.singleKeys";
const listeners = new Set<() => void>();

const read = () => localStorage.getItem(NAME) !== "off";

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Some keyboards and voice control type letters by accident, so shortcuts of one letter can be turned off. */
export const singleKeys = {
  areOn: read,
  turn(on: boolean) {
    localStorage.setItem(NAME, on ? "on" : "off");
    for (const listener of listeners) listener();
  },
  useAreOn: () => useSyncExternalStore(subscribe, read),
};

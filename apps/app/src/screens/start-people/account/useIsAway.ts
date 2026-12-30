import { useSyncExternalStore } from "react";

const events = ["focus", "blur", "visibilitychange"] as const;

const subscribe = (onChange: () => void) => {
  for (const event of events) window.addEventListener(event, onChange, true);
  return () => {
    for (const event of events) window.removeEventListener(event, onChange, true);
  };
};

/** Somebody else may look at the screen, or share it, while another window is in use. */
export const useIsAway = () => useSyncExternalStore(subscribe, () => !document.hasFocus());

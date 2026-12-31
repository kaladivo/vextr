import { useEffect, useState } from "react";

const isHere = (element: Element | null): element is HTMLElement =>
  element instanceof HTMLElement && element.isConnected;

/** What opened the sheet that is open. A sheet that takes its place goes back to the same. */
let lastOpener: Element | null = null;

/**
 * On web, goes back to what opened a sheet or a menu. The Modal does the same, but forgets it when a field or an item in
 * it takes the focus.
 */
export const useFocusBack = () => {
  const [openers] = useState(() => (typeof document === "undefined" ? [] : [document.activeElement, lastOpener]));
  useEffect(() => {
    lastOpener = openers.find(isHere) ?? null;
    return () => {
      lastOpener = null;
      openers.find(isHere)?.focus({ preventScroll: true });
    };
  }, [openers]);
};

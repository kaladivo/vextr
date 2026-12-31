import { useEffect, useState } from "react";

/** Without the skip link, which would cover the page of somebody who does not use a keyboard. */
const CONTROLS = "[role=button]:not([data-testid=skip]), a[href], input, textarea";

/** A page can get hidden before the sheet over it is drawn, and then the browser has already forgotten this. */
let lastFocused: Element | null = null;
if (typeof document !== "undefined")
  document.addEventListener("focusin", ({ target }) => {
    lastFocused = target instanceof Element ? target : null;
  });

/** The control that opened a sheet, and everything around it from the inside out. */
type Place = readonly Element[];

const placeOf = (opener: Element | null): Place =>
  opener && opener !== document.body ? [opener, ...placeOf(opener.parentElement)] : [];

const takesFocus = (element: Element) => {
  if (!(element instanceof HTMLElement)) return false;
  element.focus({ preventScroll: true });
  return document.activeElement === element;
};

/** An answer can replace the control that led to it, and the next one is as near as possible. */
const goTo = (place: Place) => {
  const around = place.filter((element) => element.isConnected);
  const [nearest] = around;
  if (!nearest) return false;
  // The page stays switched off while another sheet takes the place of this one. That sheet goes back then.
  if (nearest.closest("[inert]")) {
    lastFocused = nearest;
    return true;
  }
  return takesFocus(nearest) || around.some((element) => [...element.querySelectorAll(CONTROLS)].some(takesFocus));
};

/** What opened the sheet that is open. A sheet that takes its place goes back to the same. */
let lastPlace: Place = [];

/**
 * On web, goes back to what opened a sheet or a menu. The Modal does the same, but forgets it when a field or an item in
 * it takes the focus.
 */
export const useFocusBack = () => {
  const [places] = useState(() => (typeof document === "undefined" ? [] : [placeOf(lastFocused), lastPlace]));
  useEffect(() => {
    lastPlace = places.find(([opener]) => opener?.isConnected) ?? [];
    return () => {
      lastPlace = [];
      places.some(goTo);
    };
  }, [places]);
};

import { useSyncExternalStore } from "react";

const BROWSER_DEFAULT = 16;

const read = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / BROWSER_DEFAULT;

let scale = read();

// Follows the text size of the browser, which reaches the page as the size of 1rem.
const subscribe = (onChange: () => void) => {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;width:1rem;height:0";
  document.body.append(probe);
  const observer = new ResizeObserver(() => {
    scale = read();
    onChange();
  });
  observer.observe(probe);
  return () => {
    observer.disconnect();
    probe.remove();
  };
};

/** The text size chosen in the system or the browser, 2 is 200 %. */
export const useTextScale = () => useSyncExternalStore(subscribe, () => scale);

/** On native the Text view scales itself, on web nothing does. */
export const scalesItself = false;

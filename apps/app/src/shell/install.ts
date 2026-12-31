import { useSyncExternalStore } from "react";

/** Only Chromium has it. */
type InstallPrompt = Event & { prompt(): Promise<unknown> };

/** How this browser makes an app of the page. `prompt`: it asks by itself. Otherwise people find it in a menu. */
export type InstallWay = "prompt" | "share" | "dock" | "menu";

const { userAgent, maxTouchPoints } = navigator;
const isMac = userAgent.includes("Macintosh");
/** An iPad says that it is a Mac. */
const isIPhoneOrIPad = /iPhone|iPad/.test(userAgent) || (isMac && maxTouchPoints > 1);

/** Started from its icon, without the bars of a browser. */
export const isInstalled = matchMedia("(display-mode: standalone)").matches;

/** There the installed app does not see the data of the browser, and starts without an account. */
export const hasOwnStorage = isIPhoneOrIPad || (isMac && userAgent.includes("Version/"));

const menuWay = (): InstallWay | null => {
  if (isIPhoneOrIPad) return "share";
  if (hasOwnStorage) return "dock";
  return /Android.*Firefox/.test(userAgent) ? "menu" : null;
};

let prompt: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const setPrompt = (next: InstallPrompt | null) => {
  prompt = next;
  for (const listener of listeners) listener();
};

addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  setPrompt(event as InstallPrompt);
});
addEventListener("appinstalled", () => setPrompt(null));

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const wayNow = () => (isInstalled ? null : prompt ? "prompt" : menuWay());

/** Null when it is installed or cannot be. */
export const useInstallWay = (): InstallWay | null => useSyncExternalStore(subscribe, wayNow);

/** A browser gives a new prompt when this one was turned down. */
export function askToInstall() {
  void prompt?.prompt();
  setPrompt(null);
}

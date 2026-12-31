import { useEffect, useEffectEvent } from "react";

/** Chromium on Android. Elsewhere it would also take Escape, which has a meaning of its own here. */
type CloseWatcher = EventTarget & { destroy(): void };
const Watcher = /Android/.test(navigator.userAgent)
  ? (globalThis as { readonly CloseWatcher?: new () => CloseWatcher }).CloseWatcher
  : undefined;

/** The back button and the back gesture of Android, instead of leaving the page. */
export const useAndroidBack = (onBack: () => void, isActive = true) => {
  const goBack = useEffectEvent(onBack);
  useEffect(() => {
    if (!Watcher || !isActive) return;
    let watcher: CloseWatcher;
    /** Each one works once. */
    const watch = () => {
      watcher = new Watcher();
      watcher.addEventListener("close", () => {
        watch();
        goBack();
      });
    };
    watch();
    return () => watcher.destroy();
  }, [isActive]);
};

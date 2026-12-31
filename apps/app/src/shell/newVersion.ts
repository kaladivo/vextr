import { useEffect } from "react";
import { model } from "@/model";
import { hasUnsentPhotos } from "@/screens/chats/draft";
import { hasNewVersion } from "./serviceWorker";

const MINUTE = 60_000;
/** Nobody touched the page or typed for this long. It may have been in the background. */
const QUIET = 5 * MINUTE;
/** Their steps are only in the memory of the page. */
const FLOWS = /^\/(bring|restore|invite)/;

const hasSomethingOpen = () =>
  FLOWS.test(location.pathname) ||
  hasUnsentPhotos() ||
  document.querySelector("[aria-modal=true]") !== null ||
  [...document.querySelectorAll<HTMLInputElement>("input, textarea")].some(({ value }) => value !== "");

/** Loads the page again when a new version waits and nobody loses anything by it. The next start would have it anyway. */
export const useNewVersion = () =>
  useEffect(() => {
    let usedAt = Date.now();
    const use = () => {
      usedAt = Date.now();
    };
    const look = async () => {
      if (Date.now() - usedAt < QUIET || hasSomethingOpen() || !(await hasNewVersion())) return;
      await model.app.saved();
      location.reload();
    };
    const timer = setInterval(() => void look(), MINUTE);
    const controller = new AbortController();
    const { signal } = controller;
    // Both come before the first tap of somebody who is back after a while.
    document.addEventListener("visibilitychange", () => void look(), { signal });
    navigator.serviceWorker?.addEventListener("controllerchange", () => void look(), { signal });
    for (const type of ["pointerdown", "keydown", "wheel"]) addEventListener(type, use, { capture: true, passive: true, signal });
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, []);

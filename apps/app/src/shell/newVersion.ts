import { useEffect } from "react";
import { model, useStatus } from "@/model";
import { hasUnsentPhotos } from "@/screens/chats/draft";
import { hasNewVersion } from "./serviceWorker";

const MINUTE = 60_000;
/** Nobody touched the page or typed for this long. It may have been in the background. */
const QUIET = 5 * MINUTE;
/** They only show what is in the database. The steps and choices of other pages would be lost. */
const CALM_PAGES = /^\/(market|chats|people|my-offers|account|(chat|offer|my-offer)\/[^/]+)?$/;

const hasSomethingOpen = () =>
  !CALM_PAGES.test(location.pathname) ||
  hasUnsentPhotos() ||
  document.querySelector("[aria-modal=true]") !== null ||
  [...document.querySelectorAll<HTMLInputElement>("input, textarea")].some(({ value }) => value !== "");

/** Loads the page again when a new version waits and nobody loses anything by it. The next start would have it anyway. */
export const useNewVersion = () => {
  /** Everything is only in the memory of a private window. */
  const isTemporary = useStatus().storage === "temporary";
  useEffect(() => {
    if (isTemporary) return;
    let usedAt = Date.now();
    const use = () => {
      usedAt = Date.now();
    };
    const isCalm = () => Date.now() - usedAt >= QUIET && !hasSomethingOpen();
    const look = async () => {
      if (isCalm() && (await hasNewVersion()) && (await model.app.saved()) && isCalm()) location.reload();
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
  }, [isTemporary]);
};

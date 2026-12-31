import { type Href, usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { useI18n } from "@/i18n";
import { DETAIL_ID, LIST_ID } from "@/ui/DesktopFrame";
import { useRoom } from "@/ui/theme";
import { useGoBack } from "./navigation";
import { usePlace } from "./sections";
import { openShortcuts } from "./shortcutList";
import { singleKeys } from "./singleKeys";

const HEADINGS = "h1, h2, h3, [role=heading]";
/** Every link in a list is a row, except the tabs above it. */
const ROWS = "a[href]:not([role=tab])";

const isVisible = (element: HTMLElement) => element.checkVisibility({ visibilityProperty: true });

const visibleIn = (id: string, selector: string) =>
  [...(document.getElementById(id)?.querySelectorAll<HTMLElement>(selector) ?? [])].filter(isVisible);

const focusOn = (heading: HTMLElement) => {
  heading.tabIndex = -1;
  heading.focus();
};

const focusHeading = (...ids: readonly string[]) => {
  const heading = ids.map((id) => visibleIn(id, HEADINGS)[0]).find((found) => found !== undefined);
  if (heading) focusOn(heading);
};

/** The address changes a few frames before the page does. */
const focusHeadingAfter = (previous: HTMLElement | undefined) => {
  const deadline = performance.now() + 1000;
  let frame = 0;
  const look = () => {
    const [heading] = visibleIn(DETAIL_ID, HEADINGS);
    if (heading && heading !== previous) focusOn(heading);
    else if (performance.now() < deadline) frame = requestAnimationFrame(look);
  };
  look();
  return () => cancelAnimationFrame(frame);
};

const isTyping = () =>
  document.activeElement instanceof HTMLElement &&
  (document.activeElement.isContentEditable || document.activeElement.matches("input, textarea, select"));

const hasDialog = () => document.querySelector("[aria-modal=true]") !== null;

type Direction = "up" | "down" | "left" | "right";

const directions: Readonly<Record<string, Direction>> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

/** Where they stand decides, because the market has two columns on a large screen. */
const nextRow = (rows: readonly HTMLElement[], from: HTMLElement, direction: Direction) => {
  const { left, right, top, bottom } = from.getBoundingClientRect();
  const distances = rows.flatMap((row) => {
    const box = row.getBoundingClientRect();
    const isInColumn = box.left < right && box.right > left;
    const distance = {
      up: isInColumn ? top - box.top : 0,
      down: isInColumn ? box.top - top : 0,
      left: box.right <= left ? Math.abs(box.top - top) + 1 : 0,
      right: box.left >= right ? Math.abs(box.top - top) + 1 : 0,
    }[direction];
    const isBeside = box.top < bottom && box.bottom > top;
    const counts = distance > 0 && (direction === "up" || direction === "down" || isBeside);
    return counts ? [{ row, distance }] : [];
  });
  return distances.toSorted((a, b) => a.distance - b.distance)[0]?.row;
};

/** A list draws only the rows near the view, in any order, so its first and last one are known only after a jump. */
const goToEnd = (row: HTMLElement, end: "Home" | "End", focus: (row: HTMLElement) => void) => {
  let list: HTMLElement | null = row.parentElement;
  while (list && !/auto|scroll/.test(getComputedStyle(list).overflowY)) list = list.parentElement;
  let frames = 12;
  const jump = () => {
    if (list) list.scrollTop = end === "Home" ? 0 : list.scrollHeight;
    if (frames-- > 0) return void requestAnimationFrame(jump);
    const placed = visibleIn(LIST_ID, ROWS).map((element) => ({ element, box: element.getBoundingClientRect() }));
    const rows = placed.toSorted((a, b) => a.box.top - b.box.top || a.box.left - b.box.left);
    const last = (end === "Home" ? rows[0] : rows.at(-1))?.element;
    if (last) focus(last);
  };
  jump();
};

const nearestRow = (rows: readonly HTMLElement[], top: number) => {
  const distance = (row: HTMLElement) => Math.abs(row.getBoundingClientRect().top - top);
  return rows.toSorted((a, b) => distance(a) - distance(b))[0];
};

/**
 * A list is one stop of the Tab key, and the arrows move inside it. After Enter on a row the focus goes to what it
 * opened, and back to the row when that closes.
 */
const useListKeys = () => {
  const pathname = usePathname();
  const lastRef = useRef<HTMLElement | null>(null);
  const lastTopRef = useRef(0);
  const openedFromRef = useRef<{ readonly pathname: string; readonly heading: HTMLElement | undefined } | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { key, target } = event;
      const rows = visibleIn(LIST_ID, ROWS);
      const row = rows.find((element) => element === target);
      if (key === "Tab") {
        const stop =
          row ??
          rows.find((element) => element === lastRef.current) ??
          rows.find((element) => element.hasAttribute("aria-current")) ??
          rows[0];
        for (const element of rows) element.tabIndex = element === stop ? 0 : -1;
        return;
      }
      if (!row || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      lastRef.current = row;
      lastTopRef.current = row.getBoundingClientRect().top;
      openedFromRef.current =
        key === "Enter" ? { pathname: location.pathname, heading: visibleIn(DETAIL_ID, HEADINGS)[0] } : null;
      const focus = (next: HTMLElement) => {
        next.focus();
        lastRef.current = next;
      };
      if (key === "Home" || key === "End") {
        event.preventDefault();
        goToEnd(row, key, focus);
        return;
      }
      const direction = directions[key];
      const next = direction && nextRow(rows, row, direction);
      if (!next) return;
      event.preventDefault();
      focus(next);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  useEffect(() => {
    const last = lastRef.current;
    const openedFrom = openedFromRef.current;
    if (openedFrom && openedFrom.pathname !== pathname) {
      openedFromRef.current = null;
      return focusHeadingAfter(openedFrom.heading);
    }
    if (document.activeElement !== document.body || !last) return undefined;
    // A hidden offer or a left chat is gone from the list, and the row that took its place gets the focus.
    const next = isVisible(last) ? last : nearestRow(visibleIn(LIST_ID, ROWS), lastTopRef.current);
    next?.focus({ preventScroll: true });
    return undefined;
  }, [pathname]);
};

/** The filters beside the list work like a dialog: they take the focus, close with Escape and give the focus back. */
const useFiltersPane = () => {
  const { isWide } = useRoom();
  const isOpen = usePathname() === "/filters" && isWide;
  const close = useEffectEvent(useGoBack("/market"));

  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    const stopLooking = focusHeadingAfter(visibleIn(DETAIL_ID, HEADINGS)[0]);
    const controller = new AbortController();
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || hasDialog()) return;
        event.stopPropagation();
        close();
      },
      { capture: true, signal: controller.signal },
    );
    return () => {
      stopLooking();
      controller.abort();
      const isInList = document.activeElement?.closest(`#${LIST_ID}`) != null;
      if (!isInList && opener instanceof HTMLElement && isVisible(opener)) opener.focus({ preventScroll: true });
    };
  }, [isOpen]);
};

const TOGGLES = "[role=radio], [role=checkbox], [role=switch]";

/** React Native for the web presses only buttons with the space bar. */
const useSpace = () =>
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { key, target } = event;
      if (key !== " " || !(target instanceof HTMLElement) || !target.matches(TOGGLES)) return;
      event.preventDefault();
      if (!event.repeat) target.click();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

/** Shortcuts of the whole app. Gives what the skip link does. */
export const useKeyboard = ({
  hasAccount,
  openNewOffer,
}: {
  readonly hasAccount: boolean;
  /** Undefined while there is nobody who could see an offer. */
  readonly openNewOffer: (() => void) | undefined;
}) => {
  const router = useRouter();
  const { t } = useI18n();
  const { isList } = usePlace();
  const search = t("common.a11y.search");
  useListKeys();
  useFiltersPane();
  useSpace();

  useEffect(() => {
    if (!hasAccount) return;
    const go = (href: Href) => () => router.navigate(href);
    const focusSearch = () => {
      const [field] = visibleIn(LIST_ID, "input");
      if (field) field.focus();
      else
        visibleIn(LIST_ID, "[role=button]")
          .find((button) => button.ariaLabel === search)
          ?.click();
    };
    const actions: Readonly<Record<string, (() => void) | undefined>> = {
      "/": focusSearch,
      n: openNewOffer,
      f: go("/filters"),
      m: go("/market"),
      c: go("/chats"),
      p: go("/people"),
      "?": openShortcuts,
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.isComposing) return;
      // `key` and not `code`, because the same sign is elsewhere on a Czech keyboard.
      const action = actions[event.key.toLowerCase()];
      if (!action || isTyping() || hasDialog() || !singleKeys.areOn()) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasAccount, openNewOffer, router, search]);

  return useCallback(() => focusHeading(...(isList ? [LIST_ID, DETAIL_ID] : [DETAIL_ID, LIST_ID])), [isList]);
};

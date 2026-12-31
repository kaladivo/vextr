import { useEffect } from "react";
import { type Mode, useColours, useMode } from "@/ui/theme";

const styles = `
a { color: inherit; }
:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
input:focus-visible, textarea:focus-visible, :is(h1, h2, h3, [role=heading]):focus-visible { outline: none; }
* { scrollbar-width: thin; }
html, body { overscroll-behavior-y: contain; }
[data-testid=skip]:not(:focus) { opacity: 0 !important; pointer-events: none; }
[data-buttons=row] > * { flex: 1 1 auto !important; min-height: 48px !important; }
[data-buttons=row] > :first-child:nth-last-child(n + 3) { flex-basis: 100% !important; }
`;

/** Colours what the app does not draw itself: the edges of the page, scroll bars and the ring around the focus. */
export const usePageStyle = (language: string) => {
  const mode: Mode = useMode();
  const { page, ink } = useColours();
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = styles;
    document.head.append(style);
    // A file that misses its box would open in the place of the app.
    const ignore = (event: DragEvent) => event.preventDefault();
    window.addEventListener("dragover", ignore);
    window.addEventListener("drop", ignore);
    return () => {
      style.remove();
      window.removeEventListener("dragover", ignore);
      window.removeEventListener("drop", ignore);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.style.colorScheme = mode;
    document.body.style.backgroundColor = page;
    document.body.style.color = ink;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", page);
  }, [ink, language, mode, page]);
};

export const usePageTitle = (title: string) =>
  useEffect(() => {
    document.title = title;
  }, [title]);

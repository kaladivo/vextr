import { useEffect } from "react";
import { type Mode, useColours, useMode } from "@/ui/theme";

/** Colours what the app does not draw itself: the edges of the page, scroll bars and the ring around the focus. */
export const usePageStyle = (language: string) => {
  const mode: Mode = useMode();
  const { page, ink } = useColours();
  useEffect(() => {
    // A file that misses its box would open in the place of the app.
    const ignore = (event: DragEvent) => event.preventDefault();
    window.addEventListener("dragover", ignore);
    window.addEventListener("drop", ignore);
    return () => {
      window.removeEventListener("dragover", ignore);
      window.removeEventListener("drop", ignore);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.style.colorScheme = mode;
    document.body.style.backgroundColor = page;
    document.body.style.color = ink;
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute("content", page);
  }, [ink, language, mode, page]);
};

export const usePageTitle = (title: string) =>
  useEffect(() => {
    document.title = title;
  }, [title]);

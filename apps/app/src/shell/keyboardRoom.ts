/**
 * iOS lays the keyboard over the page and moves the page up, with its header under the status bar. The page takes the
 * part that is left instead. Containment makes sheets, which are fixed, follow the body, too. A transform would do the
 * same, but then VoiceOver marks buttons in the wrong place.
 */
const view = window.visualViewport;

const fit = () => {
  if (!view || view.scale !== 1) return;
  const isCovered = document.documentElement.clientHeight - view.height > 100;
  document.body.style.height = isCovered ? `${view.height}px` : "";
  document.body.style.contain = isCovered ? "layout" : "";
  document.body.style.position = isCovered ? "relative" : "";
  document.body.style.top = isCovered ? `${view.offsetTop}px` : "";
};

const showField = () => {
  fit();
  if (document.activeElement !== document.body) document.activeElement?.scrollIntoView({ block: "nearest" });
};

view?.addEventListener("resize", showField);
view?.addEventListener("scroll", fit);

export {};

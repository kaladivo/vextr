/**
 * iOS lays the keyboard over the page and moves the page up, with its header under the status bar. The page takes the
 * part that is left instead. The transform makes sheets, which are fixed, follow the body, too.
 */
const view = window.visualViewport;

const fit = () => {
  if (!view || view.scale !== 1) return;
  const isCovered = document.documentElement.clientHeight - view.height > 100;
  document.body.style.height = isCovered ? `${view.height}px` : "";
  document.body.style.transform = isCovered ? `translateY(${view.offsetTop}px)` : "";
};

const showField = () => {
  fit();
  if (document.activeElement !== document.body) document.activeElement?.scrollIntoView({ block: "nearest" });
};

view?.addEventListener("resize", showField);
view?.addEventListener("scroll", fit);

export {};

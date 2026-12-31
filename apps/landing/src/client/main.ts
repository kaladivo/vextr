import { startCrowd } from "./crowd";
import { all, isCalm, one } from "./dom";
import { startThread } from "./thread";

const offerLanguage = () => {
  const links = all<HTMLAnchorElement>("header .languages a");
  const known = links.map((link) => link.hreflang);
  const wanted = navigator.languages.map((language) => language.slice(0, 2)).find((language) => known.includes(language));
  const link = links.find(({ hreflang }) => hreflang === wanted && hreflang !== document.documentElement.lang);
  if (!link) return;
  link.textContent = link.title;
  link.classList.add("offered-language");
};

/** The header offers the yellow button only while no other one is in view. */
const lightHeaderButton = () => {
  const inHeader = one("header .button");
  const inView = new Set<Element>();
  const watch = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (isIntersecting) inView.add(target);
        else inView.delete(target);
      }
      inHeader.classList.toggle("main", inView.size === 0);
    },
    { rootMargin: `-${one("header").offsetHeight}px 0px 0px` },
  );
  for (const button of all("main .button.main")) watch.observe(button);
};

const moveOnArrival = () => {
  const arrivals = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        target.classList.remove("before");
        arrivals.unobserve(target);
      }
    },
    { threshold: 0.55 },
  );
  for (const panel of all(".panel.moves")) {
    panel.classList.add("before");
    arrivals.observe(panel);
  }
  one(".night").classList.add("before");
  const field = one(".field");
  field.classList.add("before");
  setTimeout(() => field.classList.remove("before"), 250);
};

const startFrontPage = () => {
  if (!isCalm) moveOnArrival();
  const fitCrowd = startCrowd();
  const layThread = startThread();
  const fit = () => {
    fitCrowd();
    layThread();
  };
  new ResizeObserver(fit).observe(one("main"));
  void document.fonts.ready.then(fit);
};

offerLanguage();
lightHeaderButton();
if (document.querySelector(".crowd")) startFrontPage();

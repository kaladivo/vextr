const KEY = "vextr-language";

const [, linked] = /^#lang=(\w+)$/.exec(location.hash) ?? [];
// The router would write the address back into the history, so `index.ts` runs this before it.
if (linked) {
  localStorage.setItem(KEY, linked);
  history.replaceState(null, "", location.pathname + location.search);
}

const kept = localStorage.getItem(KEY);
export const linkLanguage = (["cs", "sk", "en"] as const).find((known) => known === kept) ?? "system";

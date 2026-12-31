import type { Preferences } from "@/model";

type Appearance = Preferences["appearance"];

/** `public/index.html` reads it, too. */
const KEY = "vextr-appearance";

/** What was chosen, for the time until the data is open. Otherwise the app would start in the look of the system. */
export const lastAppearance = (): Appearance => (localStorage.getItem(KEY) as Appearance | null) ?? "system";

export const keepAppearance = (appearance: Appearance) =>
  appearance === "system" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, appearance);

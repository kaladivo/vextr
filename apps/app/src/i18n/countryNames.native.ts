import names from "./countryNames.json";
import type { Language } from "./translate";

/** From `scripts/countryNames.ts`. */
export function countryNames(language: Language): (id: string) => string {
  const known: Readonly<Record<string, string>> = names[language];
  return (id) => known[id] ?? id;
}

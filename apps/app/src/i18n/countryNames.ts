import type { Language } from "./translate";

export function countryNames(language: Language): (id: string) => string {
  const names = new Intl.DisplayNames(language, { type: "region" });
  return (id) => names.of(id) ?? id;
}

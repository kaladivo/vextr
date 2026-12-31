import { writeFileSync } from "node:fs";
import { countries } from "@vextr/phone-numbers";

/** Names of countries for phones, whose Hermes has no `Intl.DisplayNames`. Run `node scripts/countryNames.ts` when a country is added. */
const namesIn = (language: string) => {
  const names = new Intl.DisplayNames(language, { type: "region" });
  return Object.fromEntries(countries.map(({ id }) => [id, names.of(id)]));
};
const all = { en: namesIn("en"), cs: namesIn("cs"), sk: namesIn("sk") };
writeFileSync(new URL("../src/i18n/countryNames.json", import.meta.url), `${JSON.stringify(all)}\n`);

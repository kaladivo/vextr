import type { Countries, Country } from "@/model";
import { byName, sorted } from "@/model/list";
import { matches, plainText } from "@/model/search";

export type NamedCountry = { readonly id: Country; readonly callingCode: string; readonly name: string };

/** My own first, then by name. */
export const listCountries = ({ own, all }: Countries, nameOf: (id: string) => string): readonly NamedCountry[] =>
  sorted(
    all.map((country) => ({ ...country, name: nameOf(country.id) })),
    (a, b) => Number(b.id === own) - Number(a.id === own) || byName(a, b),
  );

/** By name, by code with or without the plus, or by the two letters. */
export function findCountries(countries: readonly NamedCountry[], search: string, of: Countries["of"]): readonly NamedCountry[] {
  const typed = plainText(search.trim()).replace(/^(00)?(?=\d)/, "+");
  const main = of(typed);
  const rank = ({ id, name }: NamedCountry) => (id === main || id.toLowerCase() === typed ? 0 : plainText(name).startsWith(typed) ? 1 : 2);
  const found = countries.filter(({ id, name, callingCode }) => matches(typed, [name, callingCode, id]));
  return typed ? sorted(found, (a, b) => rank(a) - rank(b)) : found;
}

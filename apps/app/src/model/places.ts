import type { Area } from "./shared";

/** A town or a part of one. `region` tells two towns with the same name apart. */
export type Place = Pick<Area, "name" | "cell"> & { readonly region: string };

/** The distances to choose from, in kilometres. */
export const DISTANCES = [5, 10, 25, 50, 100] as const;

/** What visitors call the towns, because the list has only the local names. */
const FOREIGN_NAMES: Readonly<Record<string, readonly string[]>> = {
  Praha: ["Prague", "Prag"],
  Brno: ["Brünn"],
  Plzeň: ["Pilsen"],
  Ostrava: ["Ostrau"],
  Olomouc: ["Olmütz"],
  "České Budějovice": ["Budweis"],
  "Karlovy Vary": ["Karlsbad", "Carlsbad"],
  "Mariánské Lázně": ["Marienbad"],
  "Český Krumlov": ["Krumau"],
  "Kutná Hora": ["Kuttenberg"],
  Liberec: ["Reichenberg"],
  "Ústí nad Labem": ["Aussig"],
  Bratislava: ["Pressburg", "Pozsony"],
  Košice: ["Kaschau", "Kassa"],
  "Banská Bystrica": ["Neusohl"],
};

/** Its own name first. "Praha 3, Žižkov" is in Prague, too. */
export function namesOf(place: string): readonly string[] {
  const town = Object.keys(FOREIGN_NAMES).find((name) => place.startsWith(name) && !/^\p{L}/u.test(place.slice(name.length)));
  return [place, ...((town && FOREIGN_NAMES[town]) || [])];
}

export type PlacesModel = {
  /** Best matches first. Searches on the device, so nobody learns what I typed. */
  usePlaces(search: string): readonly Place[];
};

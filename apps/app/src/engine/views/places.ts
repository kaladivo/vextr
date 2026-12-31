import { signal } from "@preact/signals-core";
import { namesOf, type Place, type PlacesModel } from "@/model/places";
import { plainText } from "@/model/search";
import { useValue, viewOf } from "../reactive";

const MAX_FOUND = 50;

type Entry = { readonly place: Place; readonly names: readonly string[]; readonly words: string };

/** Towns and their parts from GeoNames, the biggest first. Loaded with the first search. */
export function createPlaces() {
  const entries = signal<readonly Entry[]>([]);
  let isAsked = false;

  function load() {
    if (isAsked) return;
    isAsked = true;
    void import("../data/places.json").then(({ regions, places }) => {
      entries.value = places.map((row) => {
        const [name, region, cell] = row as [string, number, string];
        const place = { name, region: regions[region] ?? "", cell };
        const names = namesOf(name).map(plainText);
        return { place, names, words: [...names, plainText(place.region)].join(" ") };
      });
    });
  }

  const find = viewOf((search: string): readonly Place[] => {
    const typed = plainText(search.trim());
    const words = typed.split(/[\s,]+/).filter(Boolean);
    if (words.length === 0) return [];
    const found = entries.value.filter((entry) => words.every((word) => entry.words.includes(word)));
    const isBest = ({ names }: Entry) => names.some((name) => name.startsWith(typed));
    return [...found.filter(isBest), ...found.filter((entry) => !isBest(entry))].slice(0, MAX_FOUND).map(({ place }) => place);
  });

  const model: PlacesModel = {
    usePlaces(search) {
      if (search.trim()) load();
      return useValue(find(search));
    },
  };
  return { model };
}

import { matches, plainText } from "../search";
import { namesOf, type PlacesModel } from "../places";
import { PLACES } from "./data/places";
import type { DemoState } from "./state";
import { useDemo } from "./store";

function find(_: DemoState, search: string) {
  if (!search.trim()) return [];
  const starts = (place: string) => namesOf(place).some((name) => plainText(name).startsWith(plainText(search.trim())));
  const found = PLACES.filter(({ name, region }) => matches(search, [...namesOf(name), region]));
  return [...found.filter(({ name }) => starts(name)), ...found.filter(({ name }) => !starts(name))];
}

export const places: PlacesModel = {
  usePlaces: (search) => useDemo(find, search),
};

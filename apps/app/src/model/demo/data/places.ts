import { geohashCell } from "@vextr/core";
import type { Place } from "../../places";
import type { Area } from "../../shared";

const COORDINATES: readonly (readonly [name: string, region: string, latitude: number, longitude: number])[] = [
  ["Praha", "Hlavní město Praha", 50.0755, 14.4378],
  ["Praha 3, Žižkov", "Hlavní město Praha", 50.0858, 14.4561],
  ["Praha 7, Holešovice", "Hlavní město Praha", 50.1068, 14.4386],
  ["Brno", "Jihomoravský kraj", 49.1951, 16.6068],
  ["Brno-Lužánky", "Jihomoravský kraj", 49.2075, 16.6085],
  ["Brod nad Dyjí", "Jihomoravský kraj", 48.876, 16.535],
  ["Olomouc", "Olomoucký kraj", 49.5938, 17.2509],
  ["Ostrava", "Moravskoslezský kraj", 49.8209, 18.2625],
  ["Plzeň", "Plzeňský kraj", 49.7384, 13.3736],
  ["České Budějovice", "Jihočeský kraj", 48.9757, 14.4803],
  ["Liberec", "Liberecký kraj", 50.7663, 15.0543],
  ["Hradec Králové", "Královéhradecký kraj", 50.2104, 15.8252],
  ["Jihlava", "Kraj Vysočina", 49.3961, 15.5912],
  ["Zlín", "Zlínský kraj", 49.2244, 17.6628],
  ["Bratislava", "Bratislavský kraj", 48.1486, 17.1077],
  ["Trnava", "Trnavský kraj", 48.3774, 17.5883],
  ["Trenčín", "Trenčiansky kraj", 48.8945, 18.0444],
  ["Nitra", "Nitriansky kraj", 48.3069, 18.0864],
  ["Žilina", "Žilinský kraj", 49.2231, 18.7394],
  ["Banská Bystrica", "Banskobystrický kraj", 48.7363, 19.1462],
  ["Prešov", "Prešovský kraj", 49.0018, 21.2393],
  ["Košice", "Košický kraj", 48.7164, 21.2611],
  ["Lhota", "Jihočeský kraj", 49.13, 14.72],
  ["Lhota", "Zlínský kraj", 49.26, 17.58],
];

export const PLACES: readonly Place[] = COORDINATES.map(([name, region, latitude, longitude]) => ({
  name,
  region,
  cell: geohashCell(latitude, longitude),
}));

export function area(name: string, distance: number): Area {
  const place = PLACES.find((item) => item.name === name);
  if (!place) throw new Error(`No sample place is called ${name}`);
  return { name, cell: place.cell, distance };
}

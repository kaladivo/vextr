/**
 * Makes `src/engine/data/places.json` from GeoNames (CC BY 4.0, https://download.geonames.org/export/dump/):
 *   bun scripts/places.ts CZ.txt SK.txt admin2Codes.txt
 */
import { readFileSync, writeFileSync } from "node:fs";
import { geohashCell } from "@vextr/core";

const [czechia = "", slovakia = "", districts = ""] = process.argv.slice(2);
const rows = (path: string) => readFileSync(path, "utf8").split("\n").map((line) => line.split("\t"));

/** Names that GeoNames has only in English or without accents. */
const LOCAL: Readonly<Record<string, string>> = { Prague: "Praha", Pilsen: "Plzeň", "Kosice-okolie": "Košice-okolie", Namestovo: "Námestovo" };
const localName = (name: string) => LOCAL[name] ?? name;
const districtNames = new Map(
  rows(districts).map(([code = "", name = ""]) => [code, localName(name.replace(/^Okres /, "").replace(/ District$/, ""))]),
);

const places = [...rows(czechia), ...rows(slovakia)].flatMap((row) => {
  const [, name = "", , , latitude, longitude, kind, code = "", country, , region, district] = row;
  const population = Number(row[14]);
  if (kind !== "P" || !(population > 0 || code === "PPLX")) return [];
  return [{ name: localName(name), region: districtNames.get(`${country}.${region}.${district}`) ?? "", cell: geohashCell(Number(latitude), Number(longitude)), population }];
});
const regions = [...new Set(places.map(({ region }) => region))].toSorted();
const biggestFirst = places.toSorted((a, b) => b.population - a.population).map(({ name, region, cell }) => [name, regions.indexOf(region), cell]);

writeFileSync(new URL("../src/engine/data/places.json", import.meta.url), `${JSON.stringify({ regions, places: biggestFirst })}\n`);
console.log(`${places.length} places`);

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

/**
 * Lists the licences of everything in the app, for the page that shows them. The source maps of an export say which
 * packages are inside: `bunx expo export --platform all --source-maps --output-dir <folder>`, then
 * `bun scripts/licences.ts <folder>`.
 */
const [folder = "dist"] = parseArgs({ allowPositionals: true }).positionals;
const REPO = join(import.meta.dirname, "../../..");
const LICENCE_FILE = /^(licen[cs]e|copying)(\.|-|$)/i;

const read = (path: string) => readFileSync(join(REPO, path), "utf8").trim();

type Entry = { readonly name: string; readonly licence: string; readonly text: string };

/** A large map comes in sections. */
type SourceMap = { readonly sources: readonly string[] } | { readonly sections: readonly { readonly map: SourceMap }[] };
const sourcesOf = (map: SourceMap): readonly string[] => ("sections" in map ? map.sections.flatMap((section) => sourcesOf(section.map)) : map.sources);

const sources = readdirSync(folder, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".map"))
  .flatMap((file) => sourcesOf(JSON.parse(readFileSync(join(folder, file), "utf8")) as SourceMap));

/** `/node_modules/a/node_modules/@b/c/index.js` is in `node_modules/a/node_modules/@b/c`. */
const folders = new Set(sources.flatMap((source) => /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(source)?.[1] ?? []));

function readPackage(path: string): Entry[] {
  const at = [join(REPO, path), path].find((place) => existsSync(join(place, "package.json")));
  if (!at) return [];
  const { name = "", license = "" } = JSON.parse(readFileSync(join(at, "package.json"), "utf8")) as { readonly name?: string; readonly license?: string };
  if (name.startsWith("@vextr/")) return [];
  const file = readdirSync(at).find((entry) => LICENCE_FILE.test(entry));
  return [{ name, licence: license, text: file ? readFileSync(join(at, file), "utf8").trim() : (SHARED.find(({ names }) => names.test(name))?.text ?? "") }];
}

/** Packages that come without the text. Theirs is the one of the project they are part of. */
const SHARED = [
  { names: /^(@react-native\/|metro-)/, text: read("node_modules/react-native/LICENSE") },
  { names: /^expo-/, text: read("node_modules/expo/LICENSE") },
];

/** What no package manager knows about. */
const others: readonly Entry[] = [
  { name: "libsecp256k1", licence: "MIT", text: read("packages/native-crypto/vendor/secp256k1/COPYING") },
  { name: "Schibsted Grotesk", licence: "OFL-1.1", text: read("apps/app/assets/fonts/OFL-SchibstedGrotesk.txt") },
  { name: "Unbounded", licence: "OFL-1.1", text: read("apps/app/assets/fonts/OFL-Unbounded.txt") },
  { name: "GeoNames", licence: "CC-BY-4.0", text: "Names and positions of places in Czechia and Slovakia, shortened.\nhttps://www.geonames.org\nhttps://creativecommons.org/licenses/by/4.0/" },
  { name: "Unicode CLDR", licence: "Unicode-3.0", text: "Names of countries.\nhttps://cldr.unicode.org\nhttps://www.unicode.org/license.txt" },
];

const byName = new Map([...[...folders].flatMap(readPackage), ...others].map((entry) => [entry.name, entry]));
const entries = [...byName.values()].toSorted((a, b) => a.name.localeCompare(b.name, "en"));
const texts = [...new Set(entries.map(({ text }) => text))];
const packages = entries.map(({ name, licence, text }) => [name, licence, texts.indexOf(text)]);
writeFileSync(new URL("../src/engine/data/licences.json", import.meta.url), `${JSON.stringify({ packages, texts })}\n`);
console.log(`${packages.length} packages`);
for (const { name, licence, text } of entries) if (!licence || !text) console.log(`  incomplete: ${name} ${licence}`);

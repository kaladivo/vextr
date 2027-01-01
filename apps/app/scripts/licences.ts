import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

/**
 * Writes the licences of everything in the app to THIRD_PARTY_LICENCES.md. The source maps of an export say which
 * packages are inside: `bunx expo export --platform all --source-maps --output-dir <folder>`, then
 * `bun scripts/licences.ts <folder>`. Run it again when dependencies change.
 */
const [folder = "dist"] = parseArgs({ allowPositionals: true }).positionals;
const REPO = join(import.meta.dirname, "../../..");
const LICENCE_FILE = /^(licen[cs]e|copying|third_party_notices)(\.|-|$)/i;

const readText = (path: string) => readFileSync(path, "utf8").replaceAll("\r\n", "\n").trim();
const read = (path: string) => readText(join(REPO, path));

type Entry = { readonly name: string; readonly version?: string; readonly licence: string; readonly texts: readonly string[] };

/** A large map comes in sections. */
type SourceMap = { readonly sources: readonly string[] } | { readonly sections: readonly { readonly map: SourceMap }[] };
const sourcesOf = (map: SourceMap): readonly string[] => ("sections" in map ? map.sections.flatMap((section) => sourcesOf(section.map)) : map.sources);

const sources = readdirSync(folder, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".map"))
  .flatMap((file) => sourcesOf(JSON.parse(readFileSync(join(folder, file), "utf8")) as SourceMap));

/** `/node_modules/a/node_modules/@b/c/index.js` is in `node_modules/a/node_modules/@b/c`. */
const folders = new Set(sources.flatMap((source) => /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(source)?.[1] ?? []));

type PackageFile = { readonly name?: string; readonly version?: string; readonly license?: string };

function readPackage(path: string): Entry[] {
  const at = [join(REPO, path), path].find((place) => existsSync(join(place, "package.json")));
  if (!at) return [];
  const { name = "", version, license = "" } = JSON.parse(readText(join(at, "package.json"))) as PackageFile;
  if (name.startsWith("@vextr/")) return [];
  const own = readdirSync(at).filter((file) => LICENCE_FILE.test(file)).toSorted();
  const texts = own.length > 0 ? own.map((file) => readText(join(at, file))) : SHARED.filter(({ names }) => names.test(name)).map(({ text }) => text);
  return [{ name, version, licence: license, texts }];
}

/** Packages that come without the text. Theirs is the one of the project they are part of. */
const SHARED = [
  { names: /^(@react-native\/|metro-)/, text: read("node_modules/react-native/LICENSE") },
  { names: /^expo-/, text: read("node_modules/expo/LICENSE") },
];

const APACHE = read("node_modules/typescript/LICENSE.txt");

/** What no package manager knows about. */
const others: readonly Entry[] = [
  {
    name: "libsecp256k1",
    version: /^TAG="?v([\d.]+)/m.exec(read("packages/native-crypto/vendor/update-secp256k1.sh"))?.[1],
    licence: "MIT",
    texts: [read("packages/native-crypto/vendor/secp256k1/COPYING")],
  },
  {
    name: "libsodium",
    version: /^TAG=([\d.]+)/m.exec(read("packages/native-crypto/vendor/update-libsodium.sh"))?.[1],
    licence: "ISC",
    texts: [read("packages/native-crypto/vendor/libsodium/LICENSE")],
  },
  {
    name: "UnifiedPush connector (Android)",
    version: /connector:([\d.]+)/.exec(read("packages/unified-push/android/build.gradle"))?.[1],
    licence: "Apache-2.0",
    texts: [APACHE],
  },
  { name: "Tink (in the UnifiedPush connector)", licence: "Apache-2.0", texts: [APACHE] },
  { name: "zxing-cpp (in zxing-wasm)", licence: "Apache-2.0", texts: [APACHE] },
  { name: "Schibsted Grotesk (font)", licence: "OFL-1.1", texts: [read("apps/app/assets/fonts/OFL-SchibstedGrotesk.txt")] },
  { name: "Unbounded (font)", licence: "OFL-1.1", texts: [read("apps/app/assets/fonts/OFL-Unbounded.txt")] },
  {
    name: "GeoNames",
    licence: "CC-BY-4.0",
    texts: ["Names and positions of places in Czechia and Slovakia, shortened.\nhttps://www.geonames.org\nhttps://creativecommons.org/licenses/by/4.0/"],
  },
  { name: "Unicode CLDR", licence: "Unicode-3.0", texts: ["Names of countries.\nhttps://cldr.unicode.org\nhttps://www.unicode.org/license.txt"] },
];

const nameOf = ({ name, version }: Entry) => (version ? `${name} ${version}` : name);
const byName = new Map([...[...folders].flatMap(readPackage), ...others].map((entry) => [nameOf(entry), entry]));
const entries = [...byName.values()].toSorted((a, b) => nameOf(a).localeCompare(nameOf(b), "en"));
const texts = [...new Set(entries.flatMap((entry) => entry.texts))];

function rowOf({ name, version = "", licence, texts: own }: Entry) {
  const links = own.map((text) => texts.indexOf(text) + 1).map((number) => `[${number}](#text-${number})`);
  return `| ${name} | ${version} | ${licence} | ${links.join(", ") || "not in the package"} |`;
}

function sectionOf(text: string, index: number) {
  const names = entries.filter((entry) => entry.texts.includes(text)).map(nameOf);
  return `## Text ${index + 1}\n\n${names.join(", ")}\n\n~~~~text\n${text}\n~~~~`;
}

const page = `# Third-party licences

The packages, fonts and data in the Vextr app, with their licences. Many packages share the same text, so each text is here once, with the names of its packages. The libraries that CocoaPods and Gradle add to the iOS and Android apps are not listed, except UnifiedPush.

| Name | Version | Licence | Text |
|---|---|---|---|
${entries.map(rowOf).join("\n")}

${texts.map(sectionOf).join("\n\n")}
`;
writeFileSync(join(REPO, "THIRD_PARTY_LICENCES.md"), page);
console.log(`${entries.length} entries, ${texts.length} texts`);
for (const entry of entries) if (!entry.licence || entry.texts.length === 0) console.log(`  incomplete: ${nameOf(entry)} ${entry.licence}`);

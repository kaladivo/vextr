import { mkdir, rm } from "node:fs/promises";
import { basename, extname } from "node:path";
import subsetFont from "subset-font";
import { paperCss } from "../src/art/people";
import { favicon } from "../src/art/things";
import { InlineStyles, typeset } from "../src/html";
import { friendsPage } from "../src/friends";
import { networkPage } from "../src/network";
import { frontPage, lostPage } from "../src/page";
import { addressOf, places } from "../src/parts";
import { privacyPage, rulesPage } from "../src/policies";
import { site } from "../src/site";
import { languages } from "../src/texts";

const root = `${import.meta.dir}/..`;
const app = `${root}/../app`;
const dist = `${root}/dist`;

await rm(dist, { recursive: true, force: true });
await mkdir(`${dist}/assets`, { recursive: true });

/** Files with a hash in the name may be cached for ever. */
const addAsset = async (name: string, content: string | Uint8Array) => {
  const extension = extname(name);
  const path = `/assets/${basename(name, extension)}.${Bun.hash(content).toString(36).slice(0, 8)}${extension}`;
  await Bun.write(dist + path, content);
  return path;
};

const read = (path: string) => Bun.file(path).bytes();
const lamplight = async (file: string) => addAsset(file.replace("@", "-"), await read(`${app}/assets/lamplight/${file}`));

const editions = languages.map((language) => ({ language, t: typeset(language.texts) }));

const client = await Bun.build({ entrypoints: [`${root}/src/client/main.ts`], target: "browser", minify: true });
const [bundle] = client.outputs;
if (!bundle) throw new Error("The script was not bundled");
const script = await addAsset("page.js", await bundle.text());

const pages = { front: frontPage, network: networkPage, friends: friendsPage, rules: rulesPage, privacy: privacyPage };
const styles = new InlineStyles();
const styleMark = "/assets/style";
const marks = { style: styleMark, script, fonts: ["heading", "text", "strong"].map((name) => `/assets/font-${name}`) };
const editionDrafts = await Promise.all(
  editions.map(async ({ language, t }) => {
    const share = await addAsset(`share-${language.code}.png`, await read(`${root}/share/${language.code}.png`));
    const assets = { ...marks, share };
    return places.map((place) => ({
      path: `${addressOf(language, place)}index.html`,
      html: styles.extract(pages[place](language, t, assets)),
    }));
  }),
);
const drafts = [...editionDrafts.flat(), { path: "/404.html", html: styles.extract(lostPage(editions, marks)) }];

/** The fonts hold only what the pages say. */
const letters = [...new Set(drafts.map(({ html }) => html).join(""))].join("");
const addFont = async (name: string, file: string) => {
  const font = await subsetFont(Buffer.from(await read(`${app}/assets/fonts/${file}.ttf`)), letters, {
    targetFormat: "woff2",
    noLayoutClosure: true,
  });
  return addAsset(`${name}.woff2`, font);
};
const fonts: Readonly<Record<string, string>> = {
  heading: await addFont("unbounded", "Unbounded_700Bold"),
  text: await addFont("schibsted-grotesk", "SchibstedGrotesk_400Regular"),
  strong: await addFont("schibsted-grotesk-semibold", "SchibstedGrotesk_600SemiBold"),
};

const values: Readonly<Record<string, string>> = {
  "font-heading": `url(${fonts.heading})`,
  "font-text": `url(${fonts.text})`,
  "font-strong": `url(${fonts.strong})`,
  "spot-dark": `url(${await lamplight("spot-dark.png")})`,
  "spot-light": `url(${await lamplight("spot-light.png")})`,
  "stall-dark": `url(${await lamplight("stall-dark@3x.png")})`,
  "stall-light": `url(${await lamplight("stall-light@3x.png")})`,
};
const css = (await Bun.file(`${root}/src/style.css`).text()).replace(/url\(([\w-]+)\)/g, (_, name: string) => {
  const value = values[name];
  if (!value) throw new Error(`style.css asks for ${name}`);
  return value;
});
const style = await addAsset(
  "page.css",
  [paperCss("dark"), `@media print,(prefers-color-scheme:light){${paperCss("light")}}`, css, styles.css].join("\n"),
);

for (const { path, html } of drafts) {
  const linked = html
    .replace(styleMark, style)
    .replace(/\/assets\/font-(\w+)/g, (_, name: string) => fonts[name] ?? "");
  await Bun.write(dist + path, linked);
}

await Bun.write(`${dist}/favicon.svg`, favicon);
await Bun.write(`${dist}/favicon.png`, Bun.file(`${app}/assets/brand/favicon.png`));
await Bun.write(`${dist}/apple-touch-icon.png`, Bun.file(`${app}/public/apple-touch-icon.png`));
for (const font of ["Unbounded", "SchibstedGrotesk"])
  await Bun.write(`${dist}/licences/${font}.txt`, Bun.file(`${app}/assets/fonts/OFL-${font}.txt`));
await Bun.write(`${dist}/robots.txt`, `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`);
await Bun.write(
  `${dist}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${languages.flatMap((language) => places.map((place) => addressOf(language, place))).map((path) => `<url><loc>${site}${path}</loc></url>`).join("")}</urlset>\n`,
);

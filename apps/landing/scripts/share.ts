import { mkdir, rm } from "node:fs/promises";
import { chromium } from "playwright-core";
import { stallPicture } from "../src/art/stall";
import { logoMark } from "../src/art/things";
import { typeset } from "../src/html";
import { sentences } from "../src/parts";
import { languages } from "../src/texts";

const root = `${import.meta.dir}/..`;
const temporary = `${root}/dist/share`;

/** Takes the pictures for shared links from the built page. They are kept in the repository, so a build needs no browser. */
const style = [...new Bun.Glob("assets/page.*.css").scanSync(`${root}/dist`)][0];
if (!style) throw new Error("Run the build first");

const css = `
.card-page{width:1200px;height:630px;padding:34px 60px 0;display:grid;grid-template-columns:1fr auto;align-content:start;gap:22px 40px;overflow:hidden}
.card-page .logo{font-size:34px;margin:0}
.card-page h1{font-size:52px;line-height:1.1}
.card-page p{font-size:28px;line-height:1.3;margin-top:10px}
.card-page .stall{grid-column:1/-1;width:1080px;height:418px;aspect-ratio:auto;border-radius:28px 28px 0 0}
.card-page .stall>div{width:1080px;height:auto}`;

await mkdir(temporary, { recursive: true });
const server = Bun.serve({ port: 0, fetch: ({ url }) => new Response(Bun.file(`${root}/dist${new URL(url).pathname}`)) });
const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "dark" });
for (const { code, texts } of languages) {
  const { hero, meta } = typeset(texts);
  await Bun.write(
    `${temporary}/${code}.html`,
    `<!doctype html><html lang="${code}"><meta charset="utf-8"><link rel="stylesheet" href="/${style}"><style>${css}</style><body><div class="card-page"><div><h1>${sentences(hero.title)}</h1><p class="quiet">${meta.shareLine}</p></div><div class="logo">${logoMark("currentColor")}Vextr</div><div class="stall"><div>${stallPicture}</div></div></div></body></html>`,
  );
  await tab.goto(`${server.url}share/${code}.html`);
  await tab.evaluate(() => document.fonts.ready.then(() => undefined));
  await tab.screenshot({ path: `${root}/share/${code}.png` });
}
await browser.close();
await server.stop();
await rm(temporary, { recursive: true });

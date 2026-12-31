import { join } from "node:path";

/** Adds the service worker to a finished export: `bun scripts/serviceWorker.ts [folder]`. */
const app = join(import.meta.dir, "..");
const folder = Bun.argv[2] ?? join(app, "dist");
const isOff = process.env.SERVICE_WORKER === "off";

const built = await Bun.build({
  entrypoints: [join(app, "src/serviceWorker", isOff ? "off.ts" : "worker.ts")],
  target: "browser",
  minify: true,
});
const code = (await built.outputs[0]?.text()) ?? "";

const files = ["_expo/static", "assets"]
  .flatMap((part) => [...new Bun.Glob(`${part}/**/*`).scanSync(folder)])
  .filter((file) => !file.includes("/dev-"))
  .map((file) => `/${file}`)
  .toSorted();
const pageFile = Bun.file(join(folder, "index.html"));
const page = await pageFile.text();
const version = new Bun.CryptoHasher("sha256").update([page, code, ...files].join("\n")).digest("hex").slice(0, 16);

await pageFile.write(page.replace("</head>", `<meta name="version" content="${version}" /></head>`));
await Bun.write(join(folder, "sw.js"), `const VERSION=${JSON.stringify(version)},FILES=${JSON.stringify(files)};${code}`);
console.log(`Service worker ${isOff ? "off" : version}: ${files.length} files`);

import { expect, test } from "bun:test";
import { join } from "node:path";
import vercel from "../vercel.json";

const hashOf = (styles: string) => `'sha256-${new Bun.CryptoHasher("sha256").update(styles).digest("base64")}'`;

const policy = vercel.routes.map(({ headers }) => headers?.["Content-Security-Policy"]).find(Boolean);

test("the security policy allows the styles and the script of the page", async () => {
  const page = await Bun.file(join(import.meta.dir, "../public/index.html")).text();
  const [, styles = ""] = /<style>([^]+)<\/style>/.exec(page) ?? [];
  expect(policy).toContain(hashOf(styles));
  const [, script = ""] = /<script>([^]+)<\/script>/.exec(page) ?? [];
  expect(policy).toContain(`script-src 'self' 'wasm-unsafe-eval' ${hashOf(script)};`);
});

/** A new version of expo-image may need a new hash in vercel.json. */
test("the security policy allows the styles that libraries add", async () => {
  const source = await Bun.file(join(import.meta.dir, "../../../node_modules/expo-image/src/web/imageStyles.tsx")).text();
  const [, imageStyles = ""] = /`([^`]+)`/.exec(source) ?? [];
  expect(policy).toContain(hashOf(imageStyles));
  // Other libraries add an empty sheet and fill it with insertRule.
  expect(policy).toContain(hashOf(""));
});

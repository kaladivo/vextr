import { expect, test } from "bun:test";
import { join } from "node:path";
import vercel from "../vercel.json";

const hashOf = (styles: string) => `'sha256-${new Bun.CryptoHasher("sha256").update(styles).digest("base64")}'`;

/** A new version of expo-image may need a new hash in vercel.json. */
test("the security policy allows the styles that libraries add", async () => {
  const policy = vercel.headers.flatMap(({ headers }) => headers).find(({ key }) => key === "Content-Security-Policy");
  const source = await Bun.file(join(import.meta.dir, "../../../node_modules/expo-image/src/web/imageStyles.tsx")).text();
  const [, imageStyles = ""] = /`([^`]+)`/.exec(source) ?? [];
  expect(policy?.value).toContain(hashOf(imageStyles));
  // Other libraries add an empty sheet and fill it with insertRule.
  expect(policy?.value).toContain(hashOf(""));
});

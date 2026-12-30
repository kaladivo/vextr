import { expect, test } from "bun:test";
import { join, resolve } from "node:path";

const source = join(import.meta.dir, "../src/");

test("the app gets the client and its crypto, and nothing of a server", async () => {
  const { outputs, metafile } = await Bun.build({
    entrypoints: [join(source, "index.ts")],
    target: "browser",
    metafile: true,
  });
  const files = Object.keys(metafile?.inputs ?? {}).map((path) => resolve(path));
  expect(files.length).toBeGreaterThan(10);
  const foreign = files.filter(
    (path) => !path.startsWith(source) && !path.includes("/node_modules/@noble/"),
  );
  expect(foreign).toEqual([]);
  const code = await outputs[0]?.text();
  for (const serverOnly of ["bun:", "node:", "Bun.", "require("])
    expect(code).not.toContain(serverOnly);
});

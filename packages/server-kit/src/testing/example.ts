import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Environment } from "../config";
import { cleanUpLater } from "./cleanUp";

export const EXAMPLE_SEED = "ab".repeat(32);

/**
 * Builds a service, puts the bundle into an empty folder and runs it there the way its systemd unit
 * does, with the settings of `deploy/example.env`.
 */
export async function runExample(serviceFolder: string, changes: Environment = {}) {
  const folder = mkdtempSync(join(tmpdir(), "vextr-example-"));
  await Bun.build({
    entrypoints: [join(serviceFolder, "src/main.ts")],
    target: "bun",
    minify: true,
    outdir: folder,
    naming: "server.js",
  });
  writeFileSync(join(folder, "seed"), EXAMPLE_SEED);
  const example = readFileSync(join(serviceFolder, "deploy/example.env"), "utf8");
  const settings = example
    .split("\n")
    .filter((line) => /^\w+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]);

  const child = Bun.spawn([process.execPath, join(folder, "server.js")], {
    cwd: folder,
    env: {
      NODE_ENV: "production",
      SEED_FILE: join(folder, "seed"),
      STATE_DIRECTORY: join(folder, "state"),
      ...Object.fromEntries(settings),
      PORT: "0",
      ...changes,
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  cleanUpLater(async () => {
    child.kill();
    await child.exited;
    rmSync(folder, { recursive: true, force: true });
  });
  return {
    child,
    /** Waits until it listens. */
    async origin(): Promise<string> {
      const { value } = await child.stdout.getReader().read();
      const port = /:(\d+)\n/.exec(new TextDecoder().decode(value))?.[1];
      if (!port) throw new Error(await new Response(child.stderr).text());
      return `http://127.0.0.1:${port}`;
    },
  };
}

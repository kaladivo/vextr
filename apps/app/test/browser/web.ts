import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, firefox, webkit, type Page } from "playwright-core";
import type { Config } from "@/engine/config";
import type { Model } from "@/model/model";
import { startSyncRelay } from "../support/evolu";
import { startServers } from "../support/servers";
import { startHost } from "./host";

const APP = join(import.meta.dir, "../..");
/** `FIRST_PORT` moves a second run out of the way of the first. The build holds the ports. */
const FIRST_PORT = Number(process.env.FIRST_PORT ?? 47100);
const WEB_PORT = FIRST_PORT + 9;
/** `BROWSER=webkit` or `BROWSER=firefox` uses another one. */
const browserType = [webkit, firefox].find((type) => type.name() === process.env.BROWSER) ?? chromium;

/** Servers on fixed ports, and the app built for them. The build stays in `site` for the next run. */
export async function startWeb({ site, channel, ...options }: { readonly site?: string | undefined; readonly channel?: string; readonly eventInterval?: number } = {}) {
  const folder = await mkdtemp(join(tmpdir(), "vextr-web-"));
  process.chdir(folder);
  const syncRelays = [await startSyncRelay(FIRST_PORT + 5), await startSyncRelay(FIRST_PORT + 6)];
  const servers = await startServers({ port: FIRST_PORT, syncRelays: syncRelays.map(({ url }) => url), ...options });
  const pages = site ?? join(folder, "site");
  if (!existsSync(pages)) await build(servers.config, pages);
  const context = await browserType.launchPersistentContext(join(folder, "profile"), { locale: "cs-CZ", ...(channel && { channel }) });
  const hosts: ReturnType<typeof startHost>[] = [];

  /**
   * A site of their own in the one browser, because WebKit in Playwright shares OPFS between profiles, and other contexts
   * have none. Ports of one host are one site, and when WebKit ends the process that runs the shared workers of a site,
   * Evolu loads all its pages again (https://bugs.webkit.org/show_bug.cgi?id=318873).
   */
  async function open(name: string) {
    const host = startHost(pages, name, WEB_PORT + hosts.length);
    hosts.push(host);
    return browserPerson(name, await context.newPage(), host);
  }

  return {
    ...servers,
    pages,
    open,
    async stop() {
      await context.close();
      await Promise.all(hosts.map((host) => host.stop()));
      await servers.stop();
      process.chdir(APP);
      await rm(folder, { recursive: true, force: true });
    },
  };
}

async function build(config: Config, output: string): Promise<void> {
  const exporting = Bun.spawn(["bunx", "expo", "export", "--platform", "web", "--output-dir", output], {
    cwd: APP,
    env: { ...process.env, EXPO_PUBLIC_VEXTR: JSON.stringify(config) },
    stdout: "ignore",
    stderr: "pipe",
  });
  if ((await exporting.exited) !== 0) throw new Error(await new Response(exporting.stderr).text());
  await addServiceWorker(output);
}

/** `off` puts the one in its place that removes everything. */
export async function addServiceWorker(site: string, state: "on" | "off" = "on"): Promise<void> {
  await Bun.$`bun ${join(APP, "scripts/serviceWorker.ts")} ${site}`.env({ ...process.env, SERVICE_WORKER: state }).quiet();
}

export type BrowserPerson = Awaited<ReturnType<typeof browserPerson>>;

async function browserPerson(name: string, page: Page, host: ReturnType<typeof startHost>) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) errors.push(message.text());
  });

  /** Runs in the page, so `use` sees nothing from outside but `value`. */
  async function until<T, V>(what: string, use: (model: Model, value: V) => T | false | null | undefined, value?: V, timeout = 20_000): Promise<T> {
    const asked = page.evaluate(`vextr.until((model) => (${use})(model, ${JSON.stringify(value)}))`) as Promise<T>;
    const late = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(`${name} never saw: ${what}\n${errors.join("\n")}`)), timeout);
    });
    return Promise.race([asked, late]);
  }
  const act = <T, V>(run: (model: Model, value: V) => T | Promise<T>, value?: V): Promise<T> =>
    page.evaluate(`(${run})(vextr.model, ${JSON.stringify(value)})`) as Promise<T>;

  /** Like a new visit, also when the page is open. */
  async function load() {
    await page.goto("about:blank");
    await page.goto(`${host.origin}/dev-engine`);
    await page.waitForFunction(() => "vextr" in globalThis);
  }
  await load();
  return { name, page, host, errors, until, act, load };
}

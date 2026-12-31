import { join } from "node:path";

const IMAGE = "dockurr/strfry";

/** Behind the ports of everything else. The small relays of the stack stay idle. */
export const FIRST_STRFRY = 11;

type Options = { readonly port: number; readonly host: string; readonly folder: string; readonly empty: boolean };

/** The relay program that many public relays use, in Docker. Its image lets only chosen people write, which is switched off here. */
export async function startStrfry({ port, host, folder, empty }: Options) {
  const relays = await Promise.all([0, 1, 2, 3].map(async (i) => {
    const offset = FIRST_STRFRY + i;
    const name = `vextr-dev-${port + offset}`;
    const url = `ws://${host}:${port + offset}`;
    const log = join(folder, `strfry-${offset}.log`);
    if (empty) await Bun.$`docker volume rm ${name}`.quiet().nothrow();
    const settings = [`s|serviceUrl = ""|serviceUrl = "${url}"|`, 's|plugin = ".*"|plugin = ""|'].flatMap((change) => ["-e", `'${change}'`]);
    const start = `sed ${settings.join(" ")} /etc/strfry.conf.default > /etc/strfry.conf && exec ./strfry relay`;
    const published = `${host === "127.0.0.1" ? "127.0.0.1:" : ""}${port + offset}:7777`;
    // A volume, because strfry notices new events by watching its file, which does not work in a folder shared with a Mac.
    const running = Bun.spawn(["docker", "run", "--rm", "--name", name, "-p", published, "-v", `${name}:/app/strfry-db`, "-w", "/app", "--entrypoint", "sh", IMAGE, "-c", start], { stdout: "ignore", stderr: Bun.file(log) });
    await isReady(url.replace("ws:", "http:"), running, log);
    return { name, url, running };
  }));
  return {
    urls: relays.map(({ url }) => url),
    async stop() {
      await Bun.$`docker stop ${relays.map(({ name }) => name)}`.quiet().nothrow();
      await Promise.all(relays.map(({ running }) => running.exited));
    },
  };
}

async function isReady(url: string, running: Bun.Subprocess, log: string): Promise<void> {
  while (running.exitCode === null) {
    const about = await fetch(url, { headers: { accept: "application/nostr+json" } }).then((response) => response.text(), () => "");
    if (about.includes("strfry")) return;
    await Bun.sleep(200);
  }
  throw new Error(`strfry did not start: ${await Bun.file(log).text()}`);
}

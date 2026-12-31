import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { allowLocalServers } from "@vextr/core";
import type { Config } from "@/engine/config";
import { startSyncRelay } from "../support/evolu";
import { startServers } from "../support/servers";
import { configFile, DEFAULT_PORT, folderOf, readStack } from "./folder";
import { FIRST_STRFRY, startStrfry } from "./strfry";

const { values: options } = parseArgs({
  options: {
    port: { type: "string", default: DEFAULT_PORT },
    lan: { type: "boolean", default: false },
    host: { type: "string" },
    empty: { type: "boolean", default: false },
    servers: { type: "boolean", default: false },
    paced: { type: "boolean", default: false },
    strfry: { type: "boolean", default: false },
  },
});

const fail = (problem: string): never => {
  console.error(problem);
  process.exit(1);
};

const addressInNetwork = () =>
  Object.values(networkInterfaces()).flatMap((addresses = []) => addresses).find(({ family, internal }) => family === "IPv4" && !internal)?.address ??
  fail("This computer is in no network");

const port = Number(options.port);
const host = options.host ?? (options.lan ? addressInNetwork() : "127.0.0.1");
const folder = folderOf(options.port);
const [WEB, PRICES] = [port + 9, port + 10];

/** One bitcoin, in the format of Coinbase. Started first, so a second stack on the same ports ends before it touches the data. */
function startPrices() {
  const rates = { CZK: "2000000", EUR: "80000", USD: "90000" };
  const headers = { "access-control-allow-origin": "*" };
  try {
    return Bun.serve({ port: PRICES, hostname: host === "127.0.0.1" ? host : "0.0.0.0", fetch: () => Response.json({ data: { currency: "BTC", rates } }, { headers }) });
  } catch {
    return fail(`Port ${PRICES} is taken. Is another stack running? Choose other ports with --port ${port + 100}`);
  }
}

const prices = startPrices();
if (options.empty) rmSync(folder, { recursive: true, force: true });
const firstRelay = `ws://${host}:${options.strfry ? port + FIRST_STRFRY : port}`;
const before = readStack(options.port)?.roles.inbox[0] ?? firstRelay;
if (before !== firstRelay) fail(`The data in ${folder} belongs to ${before}, and offers and links hold that address. Start with the same options as before, with --empty or with another --port`);

mkdirSync(folder, { recursive: true });
// Evolu writes into the current directory.
process.chdir(folder);
allowLocalServers(host);
const strfry = options.strfry ? await startStrfry({ port, host, folder, empty: options.empty }) : undefined;
const servers = await startServers({
  port,
  host,
  folder,
  syncRelays: [(await startSyncRelay(port + 5, { name: "sync", host })).url],
  // The first one wants a login.
  pushRelay: strfry?.urls[1] ?? `ws://${host}:${port + 1}`,
  lookupQuota: 1_000_000,
  newNumbersPerDay: 1_000_000,
});
const [first = "", shared = "", second = "", profiles = ""] = strfry?.urls ?? [...servers.config.roles.market, ...servers.config.profileRelays];
const { eventInterval: _, circleSpread: __, ...paced } = servers.config;
const config: Config = {
  ...(options.paced ? paced : servers.config),
  // One relay does both, as in the real app.
  roles: { inbox: [first, shared], market: [second, shared] },
  linkyRelays: [second, shared],
  profileRelays: [profiles],
  signerRelays: [profiles],
  priceSources: [`http://${host}:${PRICES}`],
  // Browsers let a page keep data only on localhost or with https.
  webApp: `http://localhost:${WEB}`,
  localHost: host,
};
writeFileSync(configFile(options.port), JSON.stringify(config, null, 2));

console.log(`
Vextr on this computer. The code for every phone number is 000000, and no message is sent.

Web app            http://localhost:${WEB}${options.servers ? "  (not started)" : ""}
Inbox relays       ${config.roles.inbox.join("  ")}
Market relays      ${config.roles.market.join("  ")}
Nostr profiles     ${config.profileRelays.join("  ")}
Evolu relay        ${config.syncRelays.join("  ")}
Verifier           ${config.verifier.baseUrl}
Directories        ${config.directories.map(({ baseUrl }) => baseUrl).join("  ")}
Photo server       ${config.photoServers.join("  ")}
Push service       ${config.pushService.baseUrl}
Data and settings  ${folder}

People to trade with:  bun run dev:people 50${options.port === DEFAULT_PORT ? "" : ` --port ${port}`}
Ctrl+C ends it.
`);

const web = options.servers
  ? undefined
  : Bun.spawn(["bunx", "expo", "start", "--web", "--port", String(WEB)], {
      cwd: join(import.meta.dir, "../.."),
      env: { ...process.env, EXPO_PUBLIC_DEMO: "", EXPO_PUBLIC_VEXTR: JSON.stringify(config) },
      stdio: ["inherit", "inherit", "inherit"],
    });

let isStopping = false;
async function stop() {
  if (isStopping) return;
  isStopping = true;
  web?.kill();
  await Promise.all([web?.exited, prices.stop(true), servers.stop(), strfry?.stop()]);
  process.exit();
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => void stop());
void web?.exited.then(stop);

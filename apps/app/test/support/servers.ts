import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { fetchDirectoryDocument } from "@vextr/node/client";
import { startFakeRelay } from "../../../../packages/core/test/net/fake-relay";
import { loadConfig } from "../../../../services/node/src/config";
import { startServer } from "../../../../services/node/src/server";
import type { Config } from "@/engine/config";

type Options = {
  /** The first of six ports. Without it they are chosen freely. */
  readonly port?: number;
  readonly eventInterval?: number;
  readonly syncRelays?: readonly string[];
  readonly lookupQuota?: number;
};

/** Relays, two directories that send no SMS, and a photo server, all in this process. */
export async function startServers({ port, eventInterval = 1, syncRelays = ["wss://sync.test"], lookupQuota = 5000 }: Options = {}) {
  const folder = mkdtempSync(join(tmpdir(), "vextr-app-"));
  const portOf = (offset: number) => (port === undefined ? 0 : port + offset);
  const relays = [0, 1, 2].map((offset) => startFakeRelay({ port: portOf(offset), maxLimit: 5000 }));
  const urls = relays.map(({ url }) => url);

  function startNode(name: string, offset: number, env: Record<string, string>) {
    const seedFile = join(folder, `${name}.seed`);
    // The same keys every time, because a browser build holds them.
    writeFileSync(seedFile, bytesToHex(sha256(utf8ToBytes(name))));
    const config = loadConfig({
      PORT: String(portOf(offset)),
      STATE_DIRECTORY: join(folder, name),
      SEED_FILE: seedFile,
      REQUESTS_PER_MINUTE: "100000",
      LOOKUP_QUOTA: String(lookupQuota),
      SMS_PER_IP_HOUR: "1000",
      SMS_PER_IP_DAY: "1000",
      SMS_PER_DAY: "1000",
      UPLOADS_PER_HOUR: "1000",
      DISCOVERY_RELAYS: urls.join(),
      OFFER_RELAYS: urls.join(),
      ...env,
    });
    const server = startServer(config, { log: () => {} });
    return { server, address: { domain: env.DIRECTORY_DOMAIN ?? "", baseUrl: `http://${env.DIRECTORY_DOMAIN}:${server.port}` } };
  }

  // Requests go by the name of the host, so the two names of this machine are the two operators.
  const first = startNode("first", 3, { DIRECTORY_DOMAIN: "localhost", MEDIA_DOMAIN: "127.0.0.1", ATTESTS: "true", OTP_PROVIDER: "fake" });
  const { pubkey } = await fetchDirectoryDocument(first.address);
  const second = startNode("second", 4, { DIRECTORY_DOMAIN: "127.0.0.1", MEDIA_DOMAIN: "localhost", ACCEPTS: `localhost=${pubkey}` });

  const directories = await Promise.all(
    [first, second].map(async ({ address }) => {
      const document = await fetchDirectoryDocument(address);
      return { ...address, pubkey: document.pubkey, oprfKeys: { ...document.oprf.keys }, accepts: document.accepts.map(({ domain }) => domain) };
    }),
  );
  const config: Config = {
    directories,
    roles: { inbox: urls, market: urls },
    syncRelays,
    photoServers: [`http://127.0.0.1:${first.server.port}`, `http://localhost:${second.server.port}`],
    priceSources: [],
    nostrRelays: urls,
    webApp: "https://vextr.test",
    eventInterval,
    isTest: true,
  };
  return {
    config,
    relays,
    async stop() {
      await Promise.all([...relays.map((relay) => relay.stop()), first.server.stop(), second.server.stop()]);
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
export type Servers = Awaited<ReturnType<typeof startServers>>;

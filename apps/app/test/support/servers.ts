import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { directory } from "@vextr/directory";
import { media } from "@vextr/media";
import { startService, type RunningServer, type ServerConfig, type ServiceDefinition } from "@vextr/server-kit";
import { fetchDirectoryDocument } from "@vextr/service-client";
import { verifier } from "@vextr/verifier";
import { startFakeRelay } from "../../../../packages/core/test/net/fake-relay";
import type { Config, DirectoryConfig } from "@/engine/config";

type Options = {
  /** The first of ten ports. Without it they are chosen freely. */
  readonly port?: number;
  readonly eventInterval?: number;
  readonly syncRelays?: readonly string[];
  readonly lookupQuota?: number;
  /** New phone numbers that a directory takes from the verifier in a day. */
  readonly newNumbersPerDay?: number;
};

/** Relays, a verifier that sends no SMS, two directories, and a photo server, all in this process. */
export async function startServers({ port, eventInterval = 1, syncRelays = ["wss://sync.test"], lookupQuota = 5000, newNumbersPerDay = 1000 }: Options = {}) {
  const folder = mkdtempSync(join(tmpdir(), "vextr-app-"));
  const portOf = (offset: number) => (port === undefined ? 0 : port + offset);
  const relays = [0, 1, 2].map((offset) => startFakeRelay({ port: portOf(offset), maxLimit: 5000 }));
  const urls = relays.map(({ url }) => url);
  /** For everything about an npub. Never one that carries circles. */
  const profiles = startFakeRelay({ port: portOf(20) });
  const running: RunningServer[] = [];

  /** Each needs a name of its own. All of them lead to this machine. */
  function start<C extends ServerConfig>(service: ServiceDefinition<C>, domain: string, offset: number, env: Record<string, string>) {
    const name = `${service.name}-${domain}`;
    const seedFile = join(folder, `${name}.seed`);
    // The same keys every time, because a browser build holds them.
    writeFileSync(seedFile, bytesToHex(sha256(utf8ToBytes(name))));
    const config = service.loadConfig({
      DOMAIN: domain,
      PORT: String(portOf(offset)),
      STATE_DIRECTORY: join(folder, name),
      SEED_FILE: seedFile,
      REQUESTS_PER_MINUTE: "100000",
      ...env,
    });
    const server = startService(service, config, { log: () => {} });
    running.push(server);
    return { domain, baseUrl: `http://${domain}:${server.port}` };
  }

  async function pinned(address: ReturnType<typeof start>): Promise<DirectoryConfig> {
    const { pubkey, oprf } = await fetchDirectoryDocument(address);
    return { ...address, pubkey, oprfKeys: { ...oprf.keys } };
  }

  const lookups = { LOOKUP_QUOTA: String(lookupQuota) };
  const theVerifier = await pinned(
    start(verifier, "127.0.0.1", 3, { ...lookups, OTP_PROVIDER: "fake", SMS_PER_IP_HOUR: "1000", SMS_PER_IP_DAY: "1000", SMS_PER_DAY: "1000" }),
  );
  const startDirectory = (domain: string, offset: number, { domain: accepted, pubkey } = theVerifier, named = urls.join()) =>
    start(directory, domain, offset, { ...lookups, DISCOVERY_RELAYS: named, OFFER_RELAYS: named, ACCEPTS: `${accepted}=${pubkey}`, NEW_NUMBERS_PER_DAY: String(newNumbersPerDay) });
  const directories = await Promise.all([startDirectory("one.localhost", 4), startDirectory("two.localhost", 7)].map(pinned));
  const photos = start(media, "127.0.0.1", 8, { UPLOADS_PER_HOUR: "1000" });

  const config: Config = {
    verifier: theVerifier,
    directories,
    roles: { inbox: urls, market: urls },
    syncRelays,
    photoServers: [photos.baseUrl],
    priceSources: [],
    profileRelays: [profiles.url],
    signerRelays: [profiles.url],
    webApp: "https://vextr.test",
    eventInterval,
    circleSpread: 0,
    isTest: true,
  };
  return {
    config,
    relays,
    profiles,
    /** One more, that nobody uses yet. */
    startDirectory,
    async stop() {
      await Promise.all([...relays, profiles, ...running].map((server) => server.stop()));
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
export type Servers = Awaited<ReturnType<typeof startServers>>;

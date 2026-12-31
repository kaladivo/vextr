import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { directory } from "@vextr/directory";
import { media } from "@vextr/media";
import { createPush } from "@vextr/push";
import { startService, type RunningServer, type ServerConfig, type ServiceDefinition } from "@vextr/server-kit";
import { fetchDirectoryDocument } from "@vextr/service-client";
import { verifier } from "@vextr/verifier";
import { startFakeRelay, type Socket } from "../../../../packages/core/test/net/fake-relay";
import type { Config, DirectoryConfig } from "@/engine/config";
import { createPushServer } from "./push";

type Options = {
  /** The first port, up to 21 after it are used. Without it they are chosen freely. */
  readonly port?: number;
  readonly eventInterval?: number;
  readonly syncRelays?: readonly string[];
  readonly lookupQuota?: number;
  /** New phone numbers that a directory takes from the verifier in a day. */
  readonly newNumbersPerDay?: number;
  /** Numbers of relays that always say to try again later. */
  readonly stubborn?: readonly number[];
  /** Numbers of relays that show nothing to anybody. */
  readonly closed?: readonly number[];
};

function refuse(socket: Socket, { id }: { readonly id: string }) {
  socket.send(JSON.stringify(["OK", id, false, "error: try again later"]));
  return true;
}

function hide(socket: Socket, id: string) {
  socket.send(JSON.stringify(["CLOSED", id, "restricted: members only"]));
  return true;
}

/** Relays, a verifier that sends no SMS, two directories, a photo server, and push, all in this process. */
export async function startServers({ port, eventInterval = 1, syncRelays = ["wss://sync.test"], lookupQuota = 5000, newNumbersPerDay = 1000, stubborn = [], closed = [] }: Options = {}) {
  const folder = mkdtempSync(join(tmpdir(), "vextr-app-"));
  const portOf = (offset: number) => (port === undefined ? 0 : port + offset);
  const relays = [0, 1, 2].map((offset) => startFakeRelay({ port: portOf(offset), maxLimit: 5000, ...(stubborn.includes(offset) && { onEvent: refuse }), ...(closed.includes(offset) && { onReq: hide }) }));
  const urls = relays.map(({ url }) => url);
  /** For everything about an npub. Never one that carries circles. */
  const profiles = startFakeRelay({ port: portOf(20) });
  const running: RunningServer[] = [];

  /** Each needs a domain of its own. All of them lead to this machine. `before` is the domain from which it moved. */
  function start<C extends ServerConfig>(service: ServiceDefinition<C>, domain: string, offset: number, env: Record<string, string>, before = domain) {
    const name = `${service.name}-${before}`;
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
  const startVerifier = (domain: string, offset: number, before?: string) =>
    pinned(start(verifier, domain, offset, { ...lookups, OTP_PROVIDER: "fake", SMS_PER_IP_HOUR: "1000", SMS_PER_IP_DAY: "1000", SMS_PER_DAY: "1000" }, before));
  const theVerifier = await startVerifier("127.0.0.1", 3);
  const startDirectory = (domain: string, offset: number, { domain: accepted, pubkey } = theVerifier, named = urls.join(), before?: string) =>
    start(directory, domain, offset, { ...lookups, DISCOVERY_RELAYS: named, OFFER_RELAYS: named, ACCEPTS: `${accepted}=${pubkey}`, NEW_NUMBERS_PER_DAY: String(newNumbersPerDay) }, before);
  const directories = await Promise.all([startDirectory("one.localhost", 4), startDirectory("two.localhost", 7)].map(pinned));
  const startMedia = (domain: string, offset: number, before?: string) => start(media, domain, offset, { UPLOADS_PER_HOUR: "1000" }, before);
  const photos = startMedia("127.0.0.1", 8);

  const pushServer = createPushServer();
  const push = createPush(pushServer.post);
  /** The real one takes only `wss://` relays and pauses for 20 seconds. */
  const loadConfig = (env: Record<string, string | undefined>) => ({ ...push.loadConfig({ ...env, RELAY: "wss://relay.test" }), relay: urls[0] ?? "", pause: 0.5 });
  const pushService = start({ ...push, loadConfig }, "push.localhost", 21, {});

  const config: Config = {
    verifier: theVerifier,
    directories,
    roles: { inbox: urls, market: urls },
    syncRelays,
    photoServers: [photos.baseUrl],
    pushService,
    movedPhotoServers: {},
    priceSources: [],
    profileRelays: [profiles.url],
    signerRelays: [profiles.url],
    // They carry circles, as in the real app.
    linkyRelays: urls.slice(1),
    webApp: "https://vextr.test",
    eventInterval,
    circleSpread: 0,
    isTest: true,
  };
  return {
    config,
    relays,
    profiles,
    pushServer,
    /** One more, that nobody uses yet. */
    startDirectory,
    /** Every service keeps its seed and its data and gets another domain. Nothing answers at the old ones. */
    async move(): Promise<Config> {
      await Promise.all(running.splice(0).map((server) => server.stop()));
      const moved = await startVerifier("verify.localhost", 0, theVerifier.domain);
      const newPhotos = startMedia("photos.localhost", 0, photos.domain);
      return {
        ...config,
        verifier: moved,
        directories: await Promise.all(directories.map(({ domain }) => pinned(startDirectory(`new.${domain}`, 0, moved, undefined, domain)))),
        photoServers: [newPhotos.baseUrl],
        movedPhotoServers: { [photos.baseUrl]: newPhotos.baseUrl },
      };
    },
    async stop() {
      await Promise.all([...relays, profiles, ...running].map((server) => server.stop()));
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
export type Servers = Awaited<ReturnType<typeof startServers>>;

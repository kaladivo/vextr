import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { directory } from "@vextr/directory";
import { media } from "@vextr/media";
import { createPush, push as realPush } from "@vextr/push";
import { startService, type RunningServer, type ServerConfig, type ServiceDefinition } from "@vextr/server-kit";
import { fetchDirectoryDocument } from "@vextr/service-client";
import { verifier } from "@vextr/verifier";
import { startFakeRelay, type Socket } from "../../../../packages/core/test/net/fake-relay";
import type { Config, DirectoryConfig } from "@/engine/config";
import { createPushServer } from "./push";

type Options = {
  /** The first port, up to 21 after it are used. Without it they are chosen freely. */
  readonly port?: number;
  /** Where this machine is found, for a phone in the same network. */
  readonly host?: string;
  /** Keeps everything for the next start. */
  readonly folder?: string;
  readonly eventInterval?: number;
  readonly syncRelays?: readonly string[];
  /** What the push service reads. It has no login, so it needs a relay that asks for none. */
  readonly pushRelay?: string;
  readonly lookupQuota?: number;
  /** New phone numbers that a directory takes from the verifier in a day. */
  readonly newNumbersPerDay?: number;
  /** Numbers of relays that always say to try again later. */
  readonly stubborn?: readonly number[];
  /** Numbers of relays that show nothing to anybody. */
  readonly closed?: readonly number[];
  /** While it says yes, every relay wants to get less at a time, so messages wait on the device. */
  readonly isBusy?: () => boolean;
};

function refuse(socket: Socket, { id }: { readonly id: string }) {
  socket.send(JSON.stringify(["OK", id, false, "error: try again later"]));
  return true;
}

const slowDown = (isBusy: () => boolean) => (socket: Socket, { id }: { readonly id: string }) => {
  if (isBusy()) socket.send(JSON.stringify(["OK", id, false, "rate-limited: slow down"]));
  return isBusy();
};

function hide(socket: Socket, id: string) {
  socket.send(JSON.stringify(["CLOSED", id, "restricted: members only"]));
  return true;
}

/** Everybody in a test has the same address, and in a small network, too. */
const MANY = "1000000";

/** Relays, a verifier that sends no SMS, two directories, a photo server, and a push service, all in this process. */
export async function startServers({ port, host = "127.0.0.1", folder: kept, eventInterval = 1, syncRelays = ["wss://sync.test"], pushRelay, lookupQuota = 5000, newNumbersPerDay = 1000, stubborn = [], closed = [], isBusy }: Options = {}) {
  const folder = kept ?? mkdtempSync(join(tmpdir(), "vextr-app-"));
  mkdirSync(folder, { recursive: true });
  const portOf = (offset: number) => (port === undefined ? 0 : port + offset);
  // In the stack for development the first relay carries only inboxes and hands messages out only after a login.
  const likeReal = (offset: number) => ({ gated: offset === 0, file: join(folder, `relay-${offset}.jsonl`) });
  const inTrouble = (offset: number) => ({ ...(isBusy && { onEvent: slowDown(isBusy) }), ...(stubborn.includes(offset) && { onEvent: refuse }), ...(closed.includes(offset) && { onReq: hide }) });
  const startRelay = (offset: number) => startFakeRelay({ port: portOf(offset), host, ...(kept ? likeReal(offset) : { maxLimit: 5000 }), ...inTrouble(offset) });
  const relays = [0, 1, 2].map(startRelay);
  const urls = relays.map(({ url }) => url);
  /** For everything about an npub. Never one that carries circles. */
  const profiles = startRelay(20);
  const running: RunningServer[] = [];
  const isPrivate = host === "127.0.0.1";

  /** Each needs a domain of its own. All of them lead to this machine. `before` is the domain from which it moved. */
  function start<C extends ServerConfig>(service: ServiceDefinition<C>, domain: string, offset: number, env: Record<string, string>, before = domain) {
    const name = `${service.name}-${before}`;
    const seedFile = join(folder, `${name}.seed`);
    // The same keys every time, because a browser build holds them.
    writeFileSync(seedFile, bytesToHex(sha256(utf8ToBytes(name))));
    const config = service.loadConfig({
      DOMAIN: domain,
      HOST: isPrivate ? "127.0.0.1" : "0.0.0.0",
      PORT: String(portOf(offset)),
      STATE_DIRECTORY: join(folder, name),
      SEED_FILE: seedFile,
      REQUESTS_PER_MINUTE: MANY,
      ...env,
    });
    const server = startService(service, config, { log: () => {} });
    running.push(server);
    return { domain, baseUrl: `http://${isPrivate ? domain : host}:${server.port}` };
  }

  async function pinned(address: ReturnType<typeof start>): Promise<DirectoryConfig> {
    const { pubkey, oprf } = await fetchDirectoryDocument(address);
    return { ...address, pubkey, oprfKeys: { ...oprf.keys } };
  }

  const lifted = ["IP_HOUR", "IP_DAY", "COUNTRY_DAY", "DAY", ...(kept ? ["NUMBER_HOUR", "NUMBER_DAY"] : [])];
  const codes = Object.fromEntries(lifted.map((limit) => [`SMS_PER_${limit}`, MANY]));
  const lookups = { LOOKUP_QUOTA: String(lookupQuota), CONCURRENT_BATCHES: MANY };
  const startVerifier = (domain: string, offset: number, before?: string) =>
    pinned(start(verifier, domain, offset, { ...lookups, ...codes, OTP_PROVIDER: "fake", NPUBS_PER_IP_DAY: MANY }, before));
  const theVerifier = await startVerifier(host, 3);
  const startDirectory = (domain: string, offset: number, { domain: accepted, pubkey } = theVerifier, named = urls.join(), before?: string) =>
    start(directory, domain, offset, { ...lookups, DISCOVERY_RELAYS: named, OFFER_RELAYS: named, ACCEPTS: `${accepted}=${pubkey}`, NEW_NUMBERS_PER_DAY: String(newNumbersPerDay) }, before);
  const directories = await Promise.all([startDirectory("one.localhost", 4), startDirectory("two.localhost", 7)].map(pinned));
  const startMedia = (domain: string, offset: number, before?: string) => start(media, domain, offset, { UPLOADS_PER_HOUR: MANY, UPLOAD_BYTES_PER_DAY: `${MANY}000` }, before);
  const photos = startMedia(host, 8);

  const pushServer = createPushServer();
  // Only that of the stack for development posts to the internet.
  const push = kept ? realPush : createPush(pushServer.post);
  /** The real one takes only `wss://` relays and pauses for 20 seconds. */
  function loadConfig(env: Record<string, string | undefined>) {
    const real = push.loadConfig({ ...env, RELAY: "wss://relay.test" });
    const expo = kept ? real.expo : { ...real.expo, server: pushServer.expoServer };
    return { ...real, relay: pushRelay ?? urls[0] ?? "", pause: 0.5, expo };
  }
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
    reportDelay: 0,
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
      await Promise.all([...relays, profiles, pushServer, ...running].map((server) => server.stop()));
      if (!kept) rmSync(folder, { recursive: true, force: true });
    },
  };
}
export type Servers = Awaited<ReturnType<typeof startServers>>;

import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";
import {
  BlossomClient,
  DirectoryClient,
  fetchDirectoryDocument,
  type Fetch,
} from "../../src/client";
import { systemClock } from "../../src/clock";
import { loadConfig, type Config, type Environment } from "../../src/config";
import { startServer } from "../../src/server";
import { cleanUpLater } from "./cleanUp";

const PRELUDE = "https://api.prelude.dev";
export interface TestNodeOptions {
  env?: Environment;
  preludeUrl?: string;
}

/** A real server on a random port with its own state directory, seed and clock. */
export class TestNode {
  readonly directory: string;
  readonly logs: string[] = [];
  /** Seconds added to the real time. */
  timeShift = 0;
  private readonly config: Config;
  private server: ReturnType<typeof startServer>;

  constructor(options: TestNodeOptions = {}) {
    this.directory = mkdtempSync(join(tmpdir(), "vextr-node-"));
    const seedFile = join(this.directory, "seed");
    writeFileSync(seedFile, `${bytesToHex(randomBytes(32))}\n`);
    this.config = loadConfig({
      PORT: "0",
      STATE_DIRECTORY: join(this.directory, "state"),
      SEED_FILE: seedFile,
      DIRECTORY_DOMAIN: "verify.test",
      MEDIA_DOMAIN: "media.test",
      ATTESTS: "true",
      OTP_PROVIDER: "fake",
      REQUESTS_PER_MINUTE: "10000",
      ...options.env,
    });
    const provider = this.config.directory?.sms?.provider;
    if (provider?.type === "prelude") provider.baseUrl = options.preludeUrl ?? PRELUDE;
    this.server = this.start();
    cleanUpLater(async () => {
      await this.server.stop();
      rmSync(this.directory, { recursive: true, force: true });
    });
  }

  get seed(): Uint8Array {
    return this.config.seed;
  }

  get state(): string {
    return this.config.stateDirectory;
  }

  get origin(): string {
    return `http://127.0.0.1:${this.server.port}`;
  }

  /** Reads the database behind the server's back. */
  query(sql: string): unknown[] {
    const db = new Database(join(this.state, "node.sqlite"), { readonly: true });
    try {
      return db.query(sql).all();
    } finally {
      db.close();
    }
  }

  now(): number {
    return systemClock() + this.timeShift;
  }

  cleanUp(): void {
    this.server.cleanUp();
  }

  async restart(): Promise<void> {
    await this.server.stop();
    this.server = this.start();
  }

  /** Routes a public URL to this server, as Caddy would. */
  fetchFrom(ip = "198.51.100.1"): Fetch {
    return (url, init) => {
      const { host, pathname, search } = new URL(url);
      const headers = new Headers(init?.headers);
      headers.set("Host", host);
      headers.set("X-Forwarded-For", ip);
      return fetch(`${this.origin}${pathname}${search}`, { ...init, headers });
    };
  }

  async directoryClient(ip?: string): Promise<DirectoryClient> {
    const domain = this.config.directory?.domain ?? "";
    const address = { domain, fetch: this.fetchFrom(ip) };
    const { pubkey, oprf } = await fetchDirectoryDocument(address);
    return new DirectoryClient({ ...address, pubkey, oprfKeys: oprf.keys });
  }

  mediaClient(ip?: string): BlossomClient {
    return new BlossomClient({
      domain: this.config.media?.domain ?? "",
      fetch: this.fetchFrom(ip),
    });
  }

  private start(): ReturnType<typeof startServer> {
    return startServer(this.config, {
      clock: () => this.now(),
      log: (line) => this.logs.push(line),
    });
  }
}

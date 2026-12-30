import { Database } from "bun:sqlite";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";
import {
  BlossomClient,
  DirectoryClient,
  fetchDirectoryDocument,
  type Fetch,
} from "@vextr/service-client";
import { systemClock } from "../clock";
import type { Environment, ServerConfig } from "../config";
import { startService, type RunningServer, type ServiceDefinition } from "../server";
import { DATABASE_FILE } from "../store/database";
import { cleanUpLater } from "./cleanUp";

/** A real server on a random port with its own state directory, seed and clock. */
export class TestServer<C extends ServerConfig> {
  readonly folder = mkdtempSync(join(tmpdir(), "vextr-test-"));
  readonly logs: string[] = [];
  readonly config: C;
  /** Seconds added to the real time. */
  timeShift = 0;
  private server: RunningServer;

  constructor(
    private readonly service: ServiceDefinition<C>,
    env: Environment,
    change: (config: C) => void = () => {},
  ) {
    const seedFile = join(this.folder, "seed");
    writeFileSync(seedFile, `${bytesToHex(randomBytes(32))}\n`);
    this.config = service.loadConfig({
      PORT: "0",
      STATE_DIRECTORY: join(this.folder, "state"),
      SEED_FILE: seedFile,
      REQUESTS_PER_MINUTE: "10000",
      ...env,
    });
    change(this.config);
    this.server = this.start();
    cleanUpLater(async () => {
      await this.server.stop();
      rmSync(this.folder, { recursive: true, force: true });
    });
  }

  get state(): string {
    return this.config.stateDirectory;
  }

  get databaseFile(): string {
    return join(this.state, DATABASE_FILE);
  }

  get origin(): string {
    return `http://127.0.0.1:${this.server.port}`;
  }

  /** Reads the database behind the server's back. */
  query(sql: string): unknown[] {
    const db = new Database(this.databaseFile, { readonly: true });
    try {
      return db.query(sql).all();
    } finally {
      db.close();
    }
  }

  /** Everything on its disk and in its log. */
  written(): string {
    const files = readdirSync(this.state, { recursive: true, encoding: "utf8" })
      .map((name) => join(this.state, name))
      .filter((path) => statSync(path).isFile())
      .map((path) => readFileSync(path).toString("latin1"));
    return [...files, ...this.logs].join("");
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

  /** Sends a public URL to this server, as Caddy would. */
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
    const address = { domain: this.config.domain, fetch: this.fetchFrom(ip) };
    const { pubkey, oprf } = await fetchDirectoryDocument(address);
    return new DirectoryClient({ ...address, pubkey, oprfKeys: oprf.keys });
  }

  mediaClient(ip?: string): BlossomClient {
    return new BlossomClient({ domain: this.config.domain, fetch: this.fetchFrom(ip) });
  }

  private start(): RunningServer {
    return startService(this.service, this.config, {
      clock: () => this.now(),
      log: (line) => this.logs.push(line),
    });
  }
}

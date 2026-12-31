import {
  ApiError,
  DAY,
  deriveKey,
  invalidRequest,
  keyedHash,
  parseJsonObject,
  Queue,
  rateLimited,
  readBody,
  SignedRequests,
  startOfDay,
  type Route,
  type Service,
  type ServiceContext,
} from "@vextr/server-kit";
import { fromBase64, type VapidResponse } from "@vextr/service-client/wire";
import type { PushConfig } from "./config";
import type { PostLetter } from "./postLetter";
import { Vapid } from "./vapid";
import { watchWraps } from "./watchWraps";

const LIFETIME = 15 * DAY;
const ADDRESSES_PER_KEY = 5;
const PUSHES_PER_DAY = 300;
const REGISTRATIONS_PER_DAY = 1000;
const MAX_ADDRESS_LENGTH = 1000;
const MAX_LETTER_BYTES = 512;
const MAX_POSTS = 100;
const MAX_WAITING_POSTS = 1000;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS wakes (
    key TEXT, url TEXT, letter BLOB NOT NULL, expires_at INTEGER NOT NULL,
    PRIMARY KEY (key, url)
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS wakes_by_url ON wakes (url);
`;

export class Push implements Service {
  private readonly routes: Record<string, Route>;
  private readonly requests: SignedRequests;
  private readonly vapid: Vapid;
  private readonly addressKey: Uint8Array;
  private readonly posts = new Queue(MAX_POSTS, MAX_WAITING_POSTS);
  /** Addresses that got a push just now, and the last key that something arrived for since then. */
  private readonly resting = new Map<string, string | null>();
  private readonly stopWatching: () => void;
  private isFull = false;

  constructor(
    private readonly config: PushConfig,
    private readonly context: ServiceContext,
    private readonly postLetter: PostLetter,
  ) {
    const { db, clock, metrics } = context;
    db.run(SCHEMA);
    this.requests = new SignedRequests(config.domain, clock);
    this.vapid = new Vapid(deriveKey(config.seed, "vapid"));
    this.addressKey = deriveKey(config.seed, "push-address");
    const vapidResponse: VapidResponse = { public_key: this.vapid.publicKey };
    this.routes = {
      "/v1/vapid": { name: "vapid", methods: { GET: () => Response.json(vapidResponse) } },
      "/v1/wakes": { name: "wakes", methods: { POST: (request, ip) => this.register(request, ip) } },
    };
    this.stopWatching = watchWraps(config.relay, {
      onKey: (key) => this.onWrap(key),
      onProblem: (problem) => metrics.alert(problem),
    });
  }

  route(path: string): Route | undefined {
    return this.routes[path];
  }

  cleanUp(): void {
    const { db, clock, metrics } = this.context;
    db.query("DELETE FROM wakes WHERE expires_at <= ?").run(clock());
    const taken = db.query<{ count: number }, []>("SELECT count(*) AS count FROM wakes").get();
    this.isFull = (taken?.count ?? 0) >= this.config.places;
    if (this.isFull) metrics.alert("no_places_left");
  }

  stop(): void {
    this.stopWatching();
    this.resting.clear();
  }

  private async register(request: Request, ip: string): Promise<Response> {
    const body = await readBody(request);
    this.countRegistration(ip);
    const { pubkey } = this.requests.check(request, body);
    const wake = parseJsonObject(body);
    const url = readAddress(wake.url);
    if (wake.letter === null) {
      this.context.db.query("DELETE FROM wakes WHERE key = ? AND url = ?").run(pubkey, url);
      return Response.json({});
    }
    return Response.json({ expires_at: this.save(pubkey, url, readLetter(wake.letter)) });
  }

  private save(key: string, url: string, letter: Uint8Array): number {
    const { db, clock } = this.context;
    if (this.isFull && !this.findLetter(key, url))
      throw new ApiError(507, "insufficient_storage", "All places are taken");
    // Only the day, or the database would show which registrations came together.
    const expiresAt = startOfDay(clock()) + LIFETIME;
    db.query("INSERT OR REPLACE INTO wakes (key, url, letter, expires_at) VALUES (?, ?, ?, ?)").run(
      key,
      url,
      letter,
      expiresAt,
    );
    db.query(
      `DELETE FROM wakes WHERE key = ?1 AND url IN (
         SELECT url FROM wakes WHERE key = ?1
         ORDER BY url = ?2 DESC, expires_at DESC LIMIT -1 OFFSET ?3
       )`,
    ).run(key, url, ADDRESSES_PER_KEY);
    return expiresAt;
  }

  private countRegistration(ip: string): void {
    const { rateLimits, ipHasher } = this.context;
    const exceeded = rateLimits.take([
      { key: `wakes:${ipHasher.hash(ip)}`, max: REGISTRATIONS_PER_DAY, window: DAY },
    ]);
    if (exceeded) throw rateLimited("Too many registrations", exceeded.retryAfter);
  }

  private onWrap(key: string): void {
    this.context.metrics.count("wrap");
    const wakes = this.context.db
      .query<{ url: string }, [string]>("SELECT url FROM wakes WHERE key = ?")
      .all(key);
    for (const { url } of wakes) this.wake(key, url);
  }

  /** At once, then not again during the pause. What arrives in it gets one more push at its end. */
  private wake(key: string, url: string): void {
    if (this.resting.has(url)) {
      this.resting.set(url, key);
      return;
    }
    const letter = this.findLetter(key, url);
    if (!letter || !this.countPush(url)) return;
    this.resting.set(url, null);
    setTimeout(() => {
      const next = this.resting.get(url);
      this.resting.delete(url);
      if (next) this.wake(next, url);
    }, this.config.pause * 1000).unref();
    void this.post(url, letter);
  }

  private findLetter(key: string, url: string): Uint8Array | undefined {
    return this.context.db
      .query<{ letter: Uint8Array }, [string, string]>(
        "SELECT letter FROM wakes WHERE key = ? AND url = ?",
      )
      .get(key, url)?.letter;
  }

  private countPush(url: string): boolean {
    const { rateLimits, metrics } = this.context;
    const exceeded = rateLimits.take([
      { key: `push:${keyedHash(this.addressKey, url)}`, max: PUSHES_PER_DAY, window: DAY },
    ]);
    if (exceeded) metrics.count("push over_limit");
    return !exceeded;
  }

  /** Not repeated when it fails: the app looks by itself from time to time. */
  private async post(url: string, letter: Uint8Array): Promise<void> {
    const { db, clock, metrics } = this.context;
    try {
      const status = await this.posts.run(() =>
        this.postLetter(url, letter, this.vapid.authorization(url, clock())),
      );
      metrics.count(`push ${status}`);
      if (status === 404 || status === 410) db.query("DELETE FROM wakes WHERE url = ?").run(url);
    } catch {
      metrics.count("push failed");
    }
  }
}

function readAddress(value: unknown): string {
  const url = typeof value === "string" ? URL.parse(value) : null;
  // `URL` turns every spelling of an IP address into numbers, and no domain ends with a number.
  const hasDomain = /\.[a-z][a-z0-9-]*$/.test(url?.hostname ?? "");
  if (url?.protocol !== "https:" || !hasDomain || url.port + url.username + url.password !== "")
    throw invalidRequest("url must be https with a domain, without a port or a user");
  if (url.href.length > MAX_ADDRESS_LENGTH)
    throw invalidRequest(`url must have at most ${MAX_ADDRESS_LENGTH} characters`);
  return url.href;
}

function readLetter(value: unknown): Uint8Array {
  const letter = typeof value === "string" ? fromBase64(value) : undefined;
  if (!letter?.length || letter.length > MAX_LETTER_BYTES)
    throw invalidRequest(`letter must be the base64 of 1 to ${MAX_LETTER_BYTES} bytes`);
  return letter;
}

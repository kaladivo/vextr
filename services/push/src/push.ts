import { gcm } from "@noble/ciphers/aes.js";
import { bytesToUtf8, managedNonce, utf8ToBytes } from "@noble/ciphers/utils.js";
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
import { checkExpoLetter, isExpoAddress, postToExpo } from "./expo";
import type { PostLetter } from "./postLetter";
import { Vapid } from "./vapid";
import { watchWraps } from "./watchWraps";

const LIFETIME = 15 * DAY;
const ADDRESSES_PER_KEY = 5;
const PUSHES_PER_DAY = 300;
/** All readers of an offer know its key and can send junk to it. Then there is something left for the other chats. */
const PUSHES_PER_KEY = 100;
/** An address rests so many times as long as its server took to answer. So a slow one can hardly hold up the others. */
const REST_FACTOR = 100;
const REGISTRATIONS_PER_DAY = 1000;
const MAX_ADDRESS_LENGTH = 1000;
const MAX_LETTER_BYTES = 512;
const MAX_POSTS = 100;
const MAX_WAITING_POSTS = 1000;
/** Answers that mean that nobody is there any more. */
const GONE: readonly (number | string)[] = [404, 410, "DeviceNotRegistered"];

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS wakes (
    key TEXT, address TEXT, url BLOB NOT NULL, letter BLOB NOT NULL, expires_at INTEGER NOT NULL,
    PRIMARY KEY (key, address)
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS wakes_by_address ON wakes (address);
`;

/** `key` and `address` are hashes of the app key and the push address, so the database alone shows neither. */
interface Stored {
  url: Uint8Array;
  letter: Uint8Array;
}

export class Push implements Service {
  private readonly routes: Record<string, Route>;
  private readonly requests: SignedRequests;
  private readonly vapid: Vapid;
  private readonly hash: (text: string) => string;
  private readonly cipher: ReturnType<typeof sealedWith>;
  private readonly posts = new Queue(MAX_POSTS, MAX_WAITING_POSTS);
  /** Addresses that got a push just now, and the keys that something arrived for since then. */
  private readonly resting = new Map<string, Set<string>>();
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
    const hashKey = deriveKey(config.seed, "push-hash");
    this.hash = (text) => keyedHash(hashKey, text);
    this.cipher = sealedWith(deriveKey(config.seed, "push-address"));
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
    const key = this.hash(pubkey);
    if (wake.letter === null) {
      this.context.db.query("DELETE FROM wakes WHERE key = ? AND address = ?").run(key, this.hash(url));
      return Response.json({});
    }
    const letter = readLetter(wake.letter);
    const expiresAt = this.save(key, url, isExpoAddress(url) ? checkExpoLetter(letter) : letter);
    if (wake.now === true) this.wake(key, this.hash(url));
    return Response.json({ expires_at: expiresAt });
  }

  private save(key: string, url: string, letter: Uint8Array): number {
    const { db, clock } = this.context;
    const address = this.hash(url);
    if (this.isFull && !this.find(key, address))
      throw new ApiError(507, "insufficient_storage", "All places are taken");
    // Only the day, or the database would show which registrations came together.
    const expiresAt = startOfDay(clock()) + LIFETIME;
    db.query(
      "INSERT OR REPLACE INTO wakes (key, address, url, letter, expires_at) VALUES (?, ?, ?, ?, ?)",
    ).run(key, address, this.cipher.encrypt(utf8ToBytes(url)), letter, expiresAt);
    db.query(
      `DELETE FROM wakes WHERE key = ?1 AND address IN (
         SELECT address FROM wakes WHERE key = ?1
         ORDER BY address = ?2 DESC, expires_at DESC LIMIT -1 OFFSET ?3
       )`,
    ).run(key, address, ADDRESSES_PER_KEY);
    return expiresAt;
  }

  private countRegistration(ip: string): void {
    const { rateLimits, ipHasher } = this.context;
    const exceeded = rateLimits.take([
      { key: `wakes:${ipHasher.hash(ip)}`, max: REGISTRATIONS_PER_DAY, window: DAY },
    ]);
    if (exceeded) throw rateLimited("Too many registrations", exceeded.retryAfter);
  }

  private onWrap(pubkey: string): void {
    this.context.metrics.count("wrap");
    const key = this.hash(pubkey);
    const wakes = this.context.db
      .query<{ address: string }, [string]>("SELECT address FROM wakes WHERE key = ?")
      .all(key);
    for (const { address } of wakes) this.wake(key, address);
  }

  /** At once, then not again while the address rests. What arrives meanwhile gets one more push at the end. */
  private wake(key: string, address: string): boolean {
    const waiting = this.resting.get(address);
    if (waiting) {
      waiting.add(key);
      return true;
    }
    const wake = this.find(key, address);
    if (!wake || !this.countPush(key, address)) return false;
    this.resting.set(address, new Set());
    void this.post(address, wake).then((seconds) => {
      const rest = Math.max(this.config.pause, seconds * REST_FACTOR);
      setTimeout(() => this.endRest(address), rest * 1000).unref();
    });
    return true;
  }

  private endRest(address: string): void {
    const waiting = [...(this.resting.get(address) ?? [])];
    this.resting.delete(address);
    waiting.some((key) => this.wake(key, address));
  }

  private find(key: string, address: string): Stored | null {
    return this.context.db
      .query<Stored, [string, string]>("SELECT url, letter FROM wakes WHERE key = ? AND address = ?")
      .get(key, address);
  }

  private countPush(key: string, address: string): boolean {
    const { rateLimits, metrics } = this.context;
    const exceeded = rateLimits.take([
      { key: `push:${address}`, max: PUSHES_PER_DAY, window: DAY },
      { key: `push:${address} ${key}`, max: PUSHES_PER_KEY, window: DAY },
    ]);
    if (exceeded) metrics.count("push over_limit");
    return !exceeded;
  }

  /**
   * Not repeated when it fails: the app looks by itself from time to time. Returns how many seconds the server took, if
   * it is one that a stranger chose.
   */
  private async post(address: string, { url: sealed, letter }: Stored): Promise<number> {
    const { db, metrics } = this.context;
    const url = bytesToUtf8(this.cipher.decrypt(sealed));
    let startedAt = performance.now();
    try {
      const answer = await this.posts.run(() => {
        const send = this.prepare(url, letter);
        startedAt = performance.now();
        return send();
      });
      metrics.count(`push ${answer}`);
      if (GONE.includes(answer)) db.query("DELETE FROM wakes WHERE address = ?").run(address);
    } catch {
      metrics.count("push failed");
    }
    return isExpoAddress(url) ? 0 : (performance.now() - startedAt) / 1000;
  }

  private prepare(url: string, letter: Uint8Array): () => Promise<number | string> {
    if (isExpoAddress(url)) return () => postToExpo(this.config.expo, url, letter);
    const authorization = this.vapid.authorization(url, this.context.clock());
    return () => this.postLetter(url, letter, authorization);
  }
}

const sealedWith = managedNonce(gcm);

function readAddress(value: unknown): string {
  if (typeof value === "string" && isExpoAddress(value)) return value;
  const url = typeof value === "string" ? URL.parse(value) : null;
  // `URL` turns every spelling of an IP address into numbers, and no domain ends with a number.
  const hasDomain = /\.[a-z][a-z0-9-]*$/.test(url?.hostname ?? "");
  // The part after "#" is never sent, so with it one address could count as many.
  if (url?.protocol !== "https:" || !hasDomain || url.port + url.username + url.password + url.hash !== "")
    throw invalidRequest("url must be https with a domain, without a port, a user or a fragment");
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

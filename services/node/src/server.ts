import { mkdirSync } from "node:fs";
import { MINUTE, systemClock, type Clock } from "./clock";
import type { Config } from "./config";
import { directoryRoutes } from "./directory";
import { clientNetwork } from "./http/clientIp";
import { ApiError, errorResponse, rateLimited } from "./http/errors";
import { handlerFor, preflight, type Route } from "./http/router";
import { deriveKeys } from "./keys";
import { Media } from "./media";
import { Metrics } from "./metrics";
import { deleteExpired, openDatabase } from "./store/database";
import { IpHasher } from "./store/ipHasher";
import { RateLimits } from "./store/rateLimits";

const CLEANUP_INTERVAL_MS = 10 * MINUTE * 1000;
const SHUTDOWN_GRACE_MS = 8000;
/** Bun buffers about 200 KB for each client that reads slowly. */
const MAX_PENDING_FOR_DOWNLOAD = 100;
const EXPOSED_HEADERS =
  "Allow, Retry-After, X-Reason, Sunset, Accept-Ranges, Content-Range, Content-Length";
const READING_METHODS = ["GET", "HEAD", "OPTIONS"];

const HEALTH: Route = {
  name: "health",
  methods: { GET: () => Response.json({ status: "ok" }) },
};

export interface RunningServer {
  port: number;
  cleanUp(): void;
  stop(): Promise<void>;
}

export interface ServerOptions {
  clock?: Clock;
  log?: (line: string) => void;
}

/** Never log the message, it could contain user data. */
const errorClass = (error: unknown): string => (error instanceof Error ? error.name : "unknown");

export function startServer(config: Config, options: ServerOptions = {}): RunningServer {
  const clock = options.clock ?? systemClock;
  mkdirSync(config.stateDirectory, { recursive: true });
  const db = openDatabase(config.stateDirectory);
  const metrics = new Metrics(options.log);
  const rateLimits = new RateLimits(db, clock);
  const keys = deriveKeys(config.seed);
  const ipHasher = new IpHasher(db, clock, keys.ipCounter);
  const shared = { db, rateLimits, ipHasher, clock, metrics };

  const media =
    config.media &&
    new Media({
      ...shared,
      config: config.media,
      stateDirectory: config.stateDirectory,
      ownerKey: keys.blobOwner,
      isOverloaded: () => server.pendingRequests > MAX_PENDING_FOR_DOWNLOAD,
    });
  const directory =
    config.directory &&
    directoryRoutes({ ...shared, config: config.directory, seed: config.seed, keys });

  const cleanUp = (): void => {
    try {
      // Files go first: on a full disk the database cannot write until they are gone.
      media?.blobs.cleanUp();
      deleteExpired(db, clock());
      ipHasher.deleteOldSalts();
    } catch (error) {
      metrics.alert(`clean_up_failed ${errorClass(error)}`);
    }
  };
  cleanUp();
  const cleanUpTimer = setInterval(cleanUp, CLEANUP_INTERVAL_MS);

  function findRoute(request: Request): Route | undefined {
    // Null when the Host header is malformed.
    const path = URL.parse(request.url)?.pathname;
    if (path === undefined) return undefined;
    if (path === "/health") return HEALTH;
    const host = request.headers.get("host")?.replace(/:\d+$/, "").toLowerCase();
    if (host === config.directory?.domain) return directory?.get(path);
    if (host === config.media?.domain) return media?.route(path);
    return undefined;
  }

  function countRequest(ip: string): void {
    const exceeded = rateLimits.take([
      { key: `request:${ipHasher.hash(ip)}`, max: config.requestsPerMinute, window: MINUTE },
    ]);
    if (exceeded) throw rateLimited("Too many requests", exceeded.retryAfter);
  }

  async function respond(request: Request, route: Route | undefined, ip: string) {
    try {
      if (!READING_METHODS.includes(request.method)) countRequest(ip);
      if (!route) throw new ApiError(404, "not_found", "Nothing here");
      if (request.method === "OPTIONS") return preflight(route);
      return await handlerFor(route, request.method)(request, ip);
    } catch (error) {
      if (error instanceof ApiError) return errorResponse(error);
      metrics.count(`error ${errorClass(error)}`);
      return errorResponse(new ApiError(500, "internal_error", "Something went wrong"));
    }
  }

  const server = Bun.serve({
    hostname: config.hostname,
    port: config.port,
    idleTimeout: 60,
    async fetch(request, listener) {
      const ip = clientNetwork(
        listener.requestIP(request)?.address ?? "",
        request.headers.get("x-forwarded-for"),
      );
      const route = findRoute(request);
      const response = await respond(request, route, ip);
      response.headers.set("Access-Control-Allow-Origin", "*");
      response.headers.set("Access-Control-Expose-Headers", EXPOSED_HEADERS);
      metrics.count(`${route?.name ?? "unknown"} ${response.status}`);
      return response;
    },
  });

  return {
    port: server.port ?? config.port,
    cleanUp,
    async stop() {
      clearInterval(cleanUpTimer);
      const forced = setTimeout(() => server.stop(true), SHUTDOWN_GRACE_MS);
      await server.stop();
      clearTimeout(forced);
      metrics.close();
      db.close();
    },
  };
}

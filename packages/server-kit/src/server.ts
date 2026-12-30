import type { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { MINUTE, systemClock, type Clock } from "./clock";
import type { Environment, ServerConfig } from "./config";
import { clientNetwork } from "./http/clientIp";
import { ApiError, errorResponse, rateLimited } from "./http/errors";
import { handlerFor, preflight, type Route } from "./http/router";
import { deriveKey } from "./keys";
import { Metrics } from "./metrics";
import { deleteExpired, openDatabase } from "./store/database";
import { IpHasher } from "./store/ipHasher";
import { RateLimits } from "./store/rateLimits";

const CLEANUP_INTERVAL_MS = 10 * MINUTE * 1000;
const SHUTDOWN_GRACE_MS = 8000;
const EXPOSED_HEADERS =
  "Allow, Retry-After, X-Reason, Sunset, Accept-Ranges, Content-Range, Content-Length";
const READING_METHODS = ["GET", "HEAD", "OPTIONS"];

/** Names the domain, so that a deploy notices when another service answers on the port. */
const healthRoute = (domain: string): Route => ({
  name: "health",
  methods: { GET: () => Response.json({ status: "ok", domain }) },
});

export interface ServiceContext {
  db: Database;
  rateLimits: RateLimits;
  ipHasher: IpHasher;
  clock: Clock;
  metrics: Metrics;
  /** Requests that are being received or answered right now. */
  pendingRequests: () => number;
}

export interface Service {
  route(path: string): Route | undefined;
  /** Runs at the start and every ten minutes. */
  cleanUp?(): void;
}

export interface ServiceDefinition<C extends ServerConfig> {
  name: string;
  /** Throws a ConfigError that says what to change. */
  loadConfig(env: Environment): C;
  create(config: C, context: ServiceContext): Service;
}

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

export function startService<C extends ServerConfig>(
  definition: ServiceDefinition<C>,
  config: C,
  options: ServerOptions = {},
): RunningServer {
  const clock = options.clock ?? systemClock;
  mkdirSync(config.stateDirectory, { recursive: true });
  const db = openDatabase(config.stateDirectory);
  const metrics = new Metrics(options.log);
  const rateLimits = new RateLimits(db, clock);
  const ipHasher = new IpHasher(db, clock, deriveKey(config.seed, "ip-counter"));
  const service = definition.create(config, {
    db,
    rateLimits,
    ipHasher,
    clock,
    metrics,
    pendingRequests: () => server.pendingRequests,
  });

  const health = healthRoute(config.domain);

  const cleanUp = (): void => {
    try {
      // The service goes first: on a full disk the database cannot write until files are gone.
      service.cleanUp?.();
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
    return path === "/health" ? health : service.route(path);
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

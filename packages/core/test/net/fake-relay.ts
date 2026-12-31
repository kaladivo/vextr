import type { ServerWebSocket } from "bun";
import { allowLocalServers, nobleSecp, parseEvent, parseRelayUrl, type Filter, type NostrEvent } from "../../src/index";
import { tagValue, verifyEvent } from "../../src/event";

allowLocalServers();

export type FakeRelayOptions = {
  /** Default: any free one. */
  port?: number;
  /** Like strfry with NIP-59 rules: one login per connection, wraps only for their recipient. */
  gated?: boolean;
  maxLimit?: number;
  /** The NIP-11 document. Null: the relay has none. */
  info?: object | string | null;
  recipientDeletes?: boolean;
  onReq?: (socket: Socket, id: string, filter: Filter) => boolean;
  onEvent?: (socket: Socket, event: NostrEvent) => boolean;
  onAuth?: (socket: Socket) => boolean;
  onOpen?: (socket: Socket) => void;
};

/** Pages of any site may read it, like on real relays. */
const headers = { "access-control-allow-origin": "*" };

type Session = { id: number; authed?: string; challenge: string; subs: Map<string, Filter> };
export type Socket = ServerWebSocket<Session>;

const inList = (list: readonly (string | number)[] | undefined, value: string | number) => !list || list.includes(value);

function matches(filter: Filter, event: NostrEvent): boolean {
  const tags = Object.entries(filter).filter(([key]) => key.startsWith("#"));
  return (
    inList(filter.kinds, event.kind) &&
    inList(filter.ids, event.id) &&
    inList(filter.authors, event.pubkey) &&
    event.created_at >= (filter.since ?? 0) &&
    event.created_at <= (filter.until ?? Infinity) &&
    tags.every(([key, list]) => Array.isArray(list) && event.tags.some((tag) => tag[0] === key[1] && list.includes(tag[1])))
  );
}

const isExpired = (event: NostrEvent) => Number(tagValue(event, "expiration") ?? Infinity) <= Date.now() / 1000;
const isSameAddress = (a: NostrEvent, b: NostrEvent) =>
  a.kind >= 30_000 && a.kind < 40_000 && a.kind === b.kind && a.pubkey === b.pubkey && tagValue(a, "d") === tagValue(b, "d");

/** A small relay in this process. `log` holds every message with the number of the connection it came through. */
export function startFakeRelay(options: FakeRelayOptions = {}) {
  let port = options.port ?? 0;
  let sessions = 0;
  const sockets = new Set<Socket>();
  const log: { socket: number; message: unknown[] }[] = [];
  const stored = new Map<string, NostrEvent>();
  const send = (socket: Socket, ...message: unknown[]) => void socket.send(JSON.stringify(message));

  function mayRead(socket: Socket, event: NostrEvent) {
    return !options.gated || event.kind !== 1059 || tagValue(event, "p") === socket.data.authed;
  }

  function onReq(socket: Socket, id: string, filter: Filter) {
    if (options.onReq?.(socket, id, filter)) return;
    if (options.gated && !socket.data.authed && filter.kinds?.every((kind) => kind === 1059)) {
      send(socket, "AUTH", socket.data.challenge);
      return send(socket, "CLOSED", id, "ERROR: auth-required: only the recipient may read");
    }
    const limit = Math.min(filter.limit ?? Infinity, options.maxLimit ?? 500);
    [...stored.values()]
      .filter((event) => matches(filter, event) && mayRead(socket, event) && !isExpired(event))
      .toSorted((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1))
      .slice(0, limit)
      .forEach((event) => send(socket, "EVENT", id, event));
    send(socket, "EOSE", id);
    socket.data.subs.set(id, filter);
  }

  function store(event: NostrEvent) {
    if (relay.keepEphemeral || event.kind < 20000 || event.kind >= 30000) stored.set(event.id, event);
    for (const socket of sockets) {
      for (const [id, filter] of socket.data.subs) {
        if (matches(filter, event) && mayRead(socket, event)) send(socket, "EVENT", id, event);
      }
    }
  }

  function onEvent(socket: Socket, event: NostrEvent) {
    if (options.onEvent?.(socket, event)) return;
    if (!verifyEvent(nobleSecp, event)) return send(socket, "OK", event.id, false, "invalid: signature");
    if (stored.has(event.id)) return send(socket, "OK", event.id, true, "duplicate: have it");
    if (isExpired(event)) return send(socket, "OK", event.id, false, "invalid: event expired");
    const previous = [...stored.values()].find((other) => isSameAddress(other, event));
    if (previous && previous.created_at >= event.created_at) return send(socket, "OK", event.id, false, "replaced: have newer event");
    if (previous) stored.delete(previous.id);
    if (event.kind === 5) {
      const target = stored.get(tagValue(event, "e") ?? "");
      const byRecipient = options.recipientDeletes && target && tagValue(target, "p") === event.pubkey;
      if (target && (target.pubkey === event.pubkey || byRecipient)) stored.delete(target.id);
    } else store(event);
    send(socket, "OK", event.id, true, "");
  }

  function start() {
    const server = Bun.serve<Session>({
      port,
      hostname: "127.0.0.1",
      fetch(request, self) {
        const data: Session = { id: sessions, challenge: `challenge-${sessions}`, subs: new Map() };
        if (self.upgrade(request, { data })) {
          sessions += 1;
          return undefined;
        }
        const { info = { supported_nips: [40] } } = options;
        if (info === null) return new Response("no info", { status: 404, headers });
        return new Response(typeof info === "string" ? info : JSON.stringify(info), { headers });
      },
      websocket: {
        open(socket) {
          sockets.add(socket);
          options.onOpen?.(socket);
        },
        close: (socket) => void sockets.delete(socket),
        message(socket, text) {
          const message: unknown[] = JSON.parse(String(text));
          log.push({ socket: socket.data.id, message });
          const [verb, first, second] = message;
          if (verb === "REQ") return onReq(socket, String(first), second as Filter);
          if (verb === "CLOSE") return void socket.data.subs.delete(String(first));
          const event = parseEvent(first);
          if (!event) return send(socket, "NOTICE", "bad event");
          if (verb === "EVENT") return onEvent(socket, event);
          if (options.onAuth?.(socket)) return;
          const ok = tagValue(event, "challenge") === socket.data.challenge && tagValue(event, "relay") === url;
          if (socket.data.authed) return send(socket, "OK", event.id, false, "error: already authenticated");
          if (ok) socket.data.authed = event.pubkey;
          send(socket, "OK", event.id, ok, ok ? "" : "invalid: challenge");
        },
      },
    });
    port = server.port ?? 0;
    return server;
  }

  let server = start();
  const url = parseRelayUrl(`ws://127.0.0.1:${port}`) ?? "";

  const relay = {
    /** strfry keeps ephemeral events for some minutes. */
    keepEphemeral: false,
    url,
    log,
    stored,
    store,
    send,
    sockets,
    connections: () => sessions,
    /** Filters asked for, without heartbeats. */
    requests: () => log.flatMap(({ message }) => (message[0] === "REQ" && message[1] !== "h" ? [message[2] as Filter] : [])),
    dropAll() {
      for (const socket of sockets) socket.terminate();
    },
    async stop() {
      await server.stop(true);
      sockets.clear();
    },
    restart() {
      server = start();
    },
  };
  return relay;
}

export type FakeRelay = ReturnType<typeof startFakeRelay>;

export async function until(condition: () => boolean, ms = 10_000): Promise<void> {
  const end = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > end) throw new Error("condition not met in time");
    await Bun.sleep(5);
  }
}

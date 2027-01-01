import { DAY, systemClock } from "@vextr/server-kit";
import { isHexKey } from "@vextr/service-client/wire";

/**
 * Only new wraps. The second filter finds nothing, but nostr-rs-relay never confirms a question with just `limit: 0`,
 * nor the same question twice.
 */
const question = () =>
  JSON.stringify(["REQ", "wraps", { kinds: [1059], limit: 0 }, { kinds: [1059], since: systemClock() + DAY }]);

export interface WatchOptions {
  onKey(key: string): void;
  /** Once per check, until the relay shows wraps again. */
  onProblem(problem: "relay_away" | "relay_refuses"): void;
  retryAfterMs?: number;
  checkEveryMs?: number;
}

/**
 * Calls `onKey` with the recipient of every gift wrap from now on, and returns how to stop. It asks for
 * all of them, so the relay does not learn whom we wait for.
 */
export function watchWraps(
  url: string,
  { onKey, onProblem, retryAfterMs = 5000, checkEveryMs = 60_000 }: WatchOptions,
): () => void {
  let socket: Bun.WebSocket | undefined;
  let retry: Timer | undefined;
  /** Null once the relay answered since the last check. */
  let problem: Parameters<typeof onProblem>[0] | null = "relay_away";

  function connect(): void {
    disconnect();
    // The tests of the app see the type of a browser here, which has no `terminate`.
    const opened = new WebSocket(url) as Bun.WebSocket;
    socket = opened;
    opened.addEventListener("open", () => opened.send(question()));
    opened.addEventListener("message", ({ data }) => {
      if (socket === opened) read(String(data));
    });
    opened.addEventListener("close", () => {
      if (socket === opened) retry = setTimeout(connect, retryAfterMs);
    });
  }

  function disconnect(): void {
    clearTimeout(retry);
    const old = socket;
    socket = undefined;
    old?.terminate();
  }

  function read(message: string): void {
    const [type, , event] = parse(message);
    if (type === "CLOSED") problem = "relay_refuses";
    if (type === "EOSE" || type === "EVENT") problem = null;
    if (type !== "EVENT") return;
    const key = event?.tags?.find(([name]) => name === "p")?.[1];
    if (isHexKey(key)) onKey(key);
  }

  // A connection can be dead without closing, so the relay has to answer the same question again.
  function check(): void {
    if (problem) {
      onProblem(problem);
      connect();
    } else if (socket?.readyState === WebSocket.OPEN) socket.send(question());
    problem = "relay_away";
  }

  connect();
  const checks = setInterval(check, checkEveryMs);
  return () => {
    clearInterval(checks);
    disconnect();
  };
}

function parse(message: string): [type?: string, subscription?: string, event?: { tags?: string[][] }] {
  try {
    const parsed: unknown = JSON.parse(message);
    return Array.isArray(parsed) ? (parsed as ReturnType<typeof parse>) : [];
  } catch {
    return [];
  }
}

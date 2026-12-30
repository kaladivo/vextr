import { parseRelayMessage, type ClientMessage, type RelayMessage } from "./message";
import { createTimer } from "./timer";
import { clock } from "./timing";
import type { RelayUrl } from "./url";

export type SocketHandlers = {
  opened(): void;
  received(message: RelayMessage): void;
  /** Called once, and never after our own `close`. */
  closed(reason: string, hostile: boolean): void;
};

export type RelaySocket = {
  send(message: ClientMessage): void;
  /** Counts an answer that breaks the rules. Too many end the connection. */
  strike(): void;
  /** Ends the connection as if it was lost. `closed` runs before this returns. */
  drop(reason: string, hostile: boolean): void;
  close(): void;
};

const MAX_FRAME = 400_000;
const MAX_WAITING_CHARS = 32_000_000;
const MAX_STRIKES = 20;
const SLICE_MS = 12;

/**
 * Received frames wait in a bounded queue and are handled in short slices, so a flood can neither fill the memory
 * nor block the screen.
 */
export function openSocket(url: RelayUrl, connectTimeout: number, handlers: SocketHandlers): RelaySocket {
  let frames: string[] = [];
  let waitingChars = 0;
  let strikes = 0;
  let ended = false;
  let socket: WebSocket | undefined;
  const drainTimer = createTimer(drain);
  const connectTimer = createTimer(() => fail("no answer while connecting"));

  function release() {
    ended = true;
    frames = [];
    drainTimer.clear();
    connectTimer.clear();
    socket?.close();
  }

  function fail(reason: string, hostile = false) {
    if (ended) return;
    release();
    handlers.closed(reason, hostile);
  }

  function strike() {
    strikes += 1;
    if (strikes >= MAX_STRIKES) fail("sent too many broken messages", true);
  }

  function receive(data: unknown) {
    if (ended) return;
    if (typeof data !== "string" || data.length > MAX_FRAME) return strike();
    waitingChars += data.length;
    if (waitingChars > MAX_WAITING_CHARS) return fail("sent too much data", true);
    if (frames.push(data) === 1) drainTimer.set(0);
  }

  /** Ending the connection empties `frames`, which also ends the loop. */
  function drain() {
    const end = clock() + SLICE_MS;
    let next = 0;
    while (next < frames.length && clock() <= end) {
      const frame = frames[next++] ?? "";
      waitingChars -= frame.length;
      const message = parseRelayMessage(frame);
      if (message) handlers.received(message);
      else strike();
    }
    if (ended) return;
    frames = frames.slice(next);
    if (frames.length > 0) drainTimer.set(0);
  }

  // Deferred, so that `closed` never runs before the caller has the returned object.
  const failLater = (reason: string) => setTimeout(() => fail(reason), 0);

  try {
    socket = new WebSocket(url);
    connectTimer.set(connectTimeout);
    socket.addEventListener("open", () => {
      if (ended) return;
      connectTimer.clear();
      handlers.opened();
    });
    socket.addEventListener("message", ({ data }) => receive(data));
    socket.addEventListener("close", () => fail("connection closed"));
    socket.addEventListener("error", () => fail("connection failed"));
  } catch {
    failLater("cannot open a connection");
  }

  return {
    strike,
    drop: fail,
    close: release,
    send(message) {
      if (ended || socket?.readyState !== WebSocket.OPEN) return;
      try {
        socket.send(JSON.stringify(message));
      } catch {
        failLater("cannot send");
      }
    },
  };
}

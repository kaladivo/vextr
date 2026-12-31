import { cleanUpLater } from "@vextr/server-kit/testing";

/** A relay on this machine that answers as it is told to. */
export function startRelay() {
  const sockets = new Set<Bun.ServerWebSocket>();
  const relay = {
    /** Everything it was asked. */
    asked: [] as string[],
    connections: 0,
    /** Null is a relay that says nothing any more. */
    answer: ["EOSE", "wraps"] as string[] | null,
    url: "",
    /** A gift wrap for `key` arrives. */
    receive(key: string): void {
      const event = { kind: 1059, tags: [["p", key]] };
      for (const socket of sockets) socket.send(JSON.stringify(["EVENT", "wraps", event]));
    },
    send(message: string): void {
      for (const socket of sockets) socket.send(message);
    },
    hangUp(): void {
      for (const socket of sockets) socket.close();
    },
  };
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (request, listener) => (listener.upgrade(request) ? undefined : new Response()),
    websocket: {
      open(socket) {
        relay.connections++;
        sockets.add(socket);
      },
      close: (socket) => void sockets.delete(socket),
      message(socket, text) {
        relay.asked.push(String(text));
        if (relay.answer) socket.send(JSON.stringify(relay.answer));
      },
    },
  });
  relay.url = `ws://127.0.0.1:${server.port}`;
  cleanUpLater(() => server.stop(true));
  return relay;
}

/** Waits up to two seconds. */
export async function until(isTrue: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (isTrue()) return;
    await Bun.sleep(10);
  }
  throw new Error("waited too long");
}

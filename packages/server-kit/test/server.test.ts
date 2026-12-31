import { expect, test } from "bun:test";
import { readServerConfig, type ServerConfig } from "../src/config";
import { DAY } from "../src/clock";
import { receive } from "../src/http/body";
import { keyedHash } from "../src/keys";
import type { ServiceDefinition } from "../src/server";
import { TestServer } from "../src/testing";

let isBroken = false;
async function readQuickly(request: Request): Promise<Response> {
  let size = 0;
  for await (const chunk of receive(request, 0.3)) size += chunk.length;
  return new Response(String(size));
}
const service: ServiceDefinition<ServerConfig> = {
  name: "test",
  loadConfig: readServerConfig,
  create: () => ({
    route: (path) =>
      path === "/thing"
        ? { name: "thing", methods: { GET: () => new Response(), POST: () => new Response(), PUT: readQuickly } }
        : undefined,
    cleanUp() {
      if (isBroken) throw new RangeError("secret");
    },
  }),
};
const createServer = (env = {}) => new TestServer(service, { DOMAIN: "thing.test", ...env });

test("health and unknown paths", async () => {
  const { origin } = createServer();
  const response = await fetch(`${origin}/health`);
  expect([response.status, await response.json()]).toEqual([
    200,
    { status: "ok", domain: "thing.test" },
  ]);
  const unknown = await fetch(`${origin}/other`);
  expect([unknown.status, unknown.headers.get("access-control-allow-origin")]).toEqual([404, "*"]);
});

test("an IP gets 60 requests per minute, reading is free", async () => {
  const server = createServer({ REQUESTS_PER_MINUTE: "60" });
  const from = (ip: string, method: string) =>
    server.fetchFrom(ip)("https://thing.test/thing", { method });
  const post = async (ip: string) => (await from(ip, "POST")).status;
  const statuses = await Promise.all(Array.from({ length: 70 }, () => post("192.0.2.1")));
  expect(statuses.filter((status) => status === 200)).toHaveLength(60);
  expect(statuses.filter((status) => status === 429)).toHaveLength(10);
  await server.restart();
  expect(await post("192.0.2.1")).toBe(429);
  expect(await post("192.0.2.2")).toBe(200);
  expect((await from("192.0.2.1", "GET")).status).toBe(200);
});

test("a malformed Host header is an ordinary 404", async () => {
  const server = createServer();
  const { port } = new URL(server.origin);
  for (const host of ["[", "thing.test:999999", "thing.test:abc"]) {
    let answer = "";
    const socket = await Bun.connect({
      hostname: "127.0.0.1",
      port: Number(port),
      socket: { data: (_, data) => void (answer += data.toString()) },
    });
    socket.write(`GET /thing HTTP/1.1\r\nHost: ${host}\r\n\r\n`);
    await Bun.sleep(50);
    socket.end();
    expect(answer).toStartWith("HTTP/1.1 404");
  }
  await server.restart();
  expect(server.logs.join("")).toContain('"unknown 404":3');
});

test("a body that drips in is cut off together with its connection", async () => {
  const { origin } = createServer();
  let answer = "";
  let isClosed = false;
  const socket = await Bun.connect({
    hostname: "127.0.0.1",
    port: Number(new URL(origin).port),
    socket: {
      data: (_, data) => void (answer += data.toString()),
      close: () => void (isClosed = true),
    },
  });
  socket.write("PUT /thing HTTP/1.1\r\nHost: thing.test\r\nContent-Length: 1000\r\n\r\n");
  for (let drop = 0; drop < 6; drop++) {
    socket.write("x");
    await Bun.sleep(100);
  }
  expect(answer).toStartWith("HTTP/1.1 408");
  expect(answer).toContain('"too_slow"');
  expect(isClosed).toBe(true);
  const quick = await fetch(`${origin}/thing`, { method: "PUT", body: "x".repeat(1000) });
  expect(await quick.text()).toBe("1000");
});

test("a failing cleanup is reported by its class only and does not stop the server", async () => {
  const server = createServer();
  isBroken = true;
  server.cleanUp();
  isBroken = false;
  expect(server.logs).toEqual(['{"alert":"clean_up_failed RangeError"}']);
  expect((await fetch(`${server.origin}/health`)).status).toBe(200);
});

test("IPs are only kept as a hash that needs the seed, and for two days at most", async () => {
  const server = createServer();
  const ip = "198.51.100.77";
  await server.fetchFrom(ip)("https://thing.test/thing", { method: "POST" });
  expect(server.written()).toContain("request:");
  expect(server.written()).not.toContain(ip);
  // Trying every IPv4 address against the database alone must not work either.
  const [{ salt }] = server.query("SELECT salt FROM ip_salts") as [{ salt: Uint8Array }];
  expect(server.written()).not.toContain(keyedHash(salt, ip));

  server.timeShift = 2 * DAY;
  server.cleanUp();
  expect(server.query("SELECT * FROM ip_salts")).toEqual([]);
  expect(server.query("SELECT * FROM counters")).toEqual([]);
});

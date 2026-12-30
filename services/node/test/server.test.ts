import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DAY } from "../src/clock";
import { keyedHash } from "../src/keys";
import { attestPhone, FAKE_CODE, newKey, newPhone, outcomes } from "./support/clients";
import { TestNode } from "./support/node";

const main = join(import.meta.dir, "../src/main.ts");

test("health answers on any host", async () => {
  const node = new TestNode();
  const response = await fetch(`${node.origin}/health`);
  expect([response.status, await response.json()]).toEqual([200, { status: "ok" }]);
});

test("an IP gets 60 requests per minute, reading is free", async () => {
  const node = new TestNode({ env: { REQUESTS_PER_MINUTE: "60" } });
  const from = (ip: string) => async () => {
    const fetch = node.fetchFrom(ip);
    return (await fetch("https://verify.test/v1/challenge", { method: "POST" })).status;
  };
  const statuses = await Promise.all(Array.from({ length: 70 }, from("192.0.2.1")));
  expect(statuses.filter((status) => status === 200)).toHaveLength(60);
  expect(statuses.filter((status) => status === 429)).toHaveLength(10);
  await node.restart();
  expect(await from("192.0.2.1")()).toBe(429);
  expect(await from("192.0.2.2")()).toBe(200);
  const url = "https://verify.test/.well-known/featherbook.json";
  expect((await node.fetchFrom("192.0.2.1")(url)).status).toBe(200);
});

test("a malformed Host header is an ordinary 404", async () => {
  const node = new TestNode();
  const { port } = new URL(node.origin);
  for (const host of ["[", "verify.test:999999", "verify.test:abc"]) {
    let answer = "";
    const socket = await Bun.connect({
      hostname: "127.0.0.1",
      port: Number(port),
      socket: { data: (_, data) => void (answer += data.toString()) },
    });
    socket.write(`GET /x HTTP/1.1\r\nHost: ${host}\r\n\r\n`);
    await Bun.sleep(50);
    socket.end();
    expect(answer).toStartWith("HTTP/1.1 404");
  }
  await node.restart();
  expect(node.logs.join("")).toContain('"unknown 404":3');
});

test("a failing cleanup is reported and does not stop the server", async () => {
  const node = new TestNode();
  rmSync(join(node.state, "blobs"), { recursive: true });
  node.cleanUp();
  expect(node.logs.join("")).toContain("clean_up_failed");
  expect((await fetch(`${node.origin}/health`)).status).toBe(200);
});

test("neither disk nor logs ever hold a number, a key or an IP", async () => {
  const node = new TestNode();
  const ip = "198.51.100.77";
  const directory = await node.directoryClient(ip);
  const [phone, key, owner, uploader] = [newPhone(), newKey(), newKey(), newKey()];
  await attestPhone(directory, phone, key);
  await directory.verifyNostr(owner, [key]);
  await outcomes([directory.confirm("x", FAKE_CODE, [])]);
  const { session } = await directory.verifyPhone(phone, [key]);
  await outcomes([directory.confirm(session, "123456", [])]);
  await node.mediaClient(ip).upload(new Uint8Array(100), uploader);

  const everything = () =>
    readdirSync(node.state, { recursive: true, encoding: "utf8" })
      .map((name) => join(node.state, name))
      .filter((path) => statSync(path).isFile())
      .map((path) => readFileSync(path).toString("latin1"))
      .join("") + node.logs.join("");
  const secrets = [phone.slice(5), key.pubkey, owner.pubkey, uploader.pubkey, ip];
  for (const secret of secrets) expect(everything()).not.toContain(secret);
  await node.restart();
  expect(node.logs.join("")).toContain('"verify 200":3');
  for (const secret of secrets) expect(everything()).not.toContain(secret);

  // Trying every IPv4 address against the database alone must not work either.
  const [{ salt }] = node.query("SELECT salt FROM ip_salts") as [{ salt: Uint8Array }];
  expect(everything()).toContain("request:");
  expect(everything()).not.toContain(keyedHash(salt, ip));

  const salts = () => node.query("SELECT count(*) AS n FROM ip_salts");
  expect(salts()).toEqual([{ n: 1 }]);
  node.timeShift = 2 * DAY;
  node.cleanUp();
  expect(salts()).toEqual([{ n: 0 }]);
  expect(node.query("SELECT count(*) AS n FROM counters")).toEqual([{ n: 0 }]);
  expect(node.query("SELECT count(*) AS n FROM used_ids")).toEqual([{ n: 0 }]);
});

const directory = mkdtempSync(join(tmpdir(), "vextr-main-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));
const seedFile = join(directory, "seed");
writeFileSync(seedFile, "ab".repeat(32));

const run = (env: Record<string, string>) =>
  Bun.spawn(["bun", main], {
    env: { PATH: process.env.PATH, SEED_FILE: seedFile, STATE_DIRECTORY: directory, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });

test("bad configuration ends the process with one clear line", async () => {
  const process = run({});
  expect(await process.exited).toBe(1);
  expect(await new Response(process.stderr).text()).toBe(
    "Configuration error: Set DIRECTORY_DOMAIN, MEDIA_DOMAIN or both\n",
  );
});

test("SIGTERM lets a running request finish", async () => {
  const process = run({ PORT: "0", MEDIA_DOMAIN: "media.test" });
  const reader = process.stdout.getReader();
  const { value } = await reader.read();
  const port = /:(\d+)\n/.exec(new TextDecoder().decode(value))?.[1];
  let answer = "";
  const socket = await Bun.connect({
    hostname: "127.0.0.1",
    port: Number(port),
    socket: { data: (_, data) => void (answer += data.toString()) },
  });
  const event = await newKey().signEvent({
    kind: 24242,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ["t", "upload"],
      ["x", new Bun.CryptoHasher("sha256").update("hello").digest("hex")],
      ["expiration", String(Math.floor(Date.now() / 1000) + 60)],
    ],
    content: "",
  });
  const token = Buffer.from(JSON.stringify(event)).toString("base64url");
  socket.write(
    `PUT /upload HTTP/1.1\r\nHost: media.test\r\nConnection: close\r\nContent-Length: 5\r\nAuthorization: Nostr ${token}\r\n\r\nhe`,
  );
  await Bun.sleep(100);
  process.kill("SIGTERM");
  await Bun.sleep(100);
  socket.write("llo");
  expect(await process.exited).toBe(0);
  expect(answer).toStartWith("HTTP/1.1 201");
}, 15_000);

import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";
import { DAY, type Environment } from "@vextr/server-kit";
import { codeOf, errorOf, newKey, outcomes, refusal, TestServer } from "@vextr/server-kit/testing";
import { BlossomClient, type BlobDescriptor, type EventTemplate, type Signer } from "@vextr/service-client";
import { readdirSync, statfsSync, truncateSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { basename, join } from "node:path";
import { media as service } from "../src";

const createMedia = (env: Environment = {}) =>
  new TestServer(service, { DOMAIN: "media.test", ...env });
const node = createMedia({ MEDIA_MAX_BLOB_BYTES: "50000", UPLOADS_PER_HOUR: "1000" });
const media = node.mediaClient();
const fetch = node.fetchFrom();
const hashOf = (data: Uint8Array) => bytesToHex(sha256(data));
const files = (of = node) => readdirSync(join(of.state, "blobs")).toSorted();
const uploadsInProgress = () => readdirSync(join(node.state, "uploads"));

async function token(key: Signer, tags: string[][], change: Partial<EventTemplate> = {}) {
  const event = await key.signEvent({
    kind: 24242,
    created_at: node.now(),
    tags,
    content: "Upload blob",
    ...change,
  });
  return `Nostr ${Buffer.from(JSON.stringify(event)).toString("base64url")}`;
}

const uploadTags = (hash: string): string[][] => [
  ["t", "upload"],
  ["x", hash],
  ["expiration", String(node.now() + 60)],
];

/** To the path of its hash, unless told otherwise. */
async function put(data: Uint8Array<ArrayBuffer>, init: RequestInit = {}, path = hashOf(data)) {
  const headers = new Headers(init.headers);
  if (!headers.has("Authorization"))
    headers.set("Authorization", await token(newKey(), uploadTags(hashOf(data))));
  return fetch(`https://media.test/${path}`, { method: "PUT", body: data, ...init, headers });
}

test("upload, has, download, delete", async () => {
  const data = randomBytes(20_000);
  const key = newKey();
  const hash = hashOf(data);
  expect(await media.find(hash)).toBeNull();
  expect(await media.upload(data, key)).toEqual({
    url: `https://media.test/${hash}.bin`,
    sha256: hash,
    size: 20_000,
    type: "application/octet-stream",
    uploaded: expect.any(Number),
  });
  expect(await media.find(hash)).toEqual({ keptUntil: expect.any(Number) });
  expect(await media.download(hash, data.length)).toEqual(data);
  await expect(media.download(hash, data.length - 1)).rejects.toThrow("sent too much");

  expect(await codeOf(media.delete(hash, newKey()))).toBe("forbidden");
  await media.delete(hash, key);
  expect(await media.find(hash)).toBeNull();
  expect(await codeOf(media.delete(hash, key))).toBe("not_found");
  expect(files()).not.toContain(hash);
});

test("a blob that the operator emptied by its address does not come back with another upload", async () => {
  const data = randomBytes(1000);
  await media.upload(data, newKey());
  const { url } = await media.upload(data, newKey());
  truncateSync(join(node.state, "blobs", basename(url, ".bin")));
  for (const upload of [null, data]) {
    if (upload) await media.upload(upload, newKey());
    const response = await fetch(url);
    expect([response.status, (await response.bytes()).length]).toEqual([200, 0]);
  }
});

test("GET and HEAD", async () => {
  const data = randomBytes(1000);
  await media.upload(data, newKey());
  const url = `https://media.test/${hashOf(data)}`;
  for (const [method, path] of [
    ["GET", url],
    ["GET", `${url}.png`],
    ["HEAD", url],
  ] as const) {
    const response = await fetch(path, { method });
    expect(response.status).toBe(200);
    const { headers } = response;
    expect(headers.get("content-type")).toBe("application/octet-stream");
    expect(headers.get("content-length")).toBe(method === "HEAD" ? "1000" : null);
    expect(headers.get("access-control-allow-origin")).toBe("*");
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    const sunset = Date.parse(headers.get("sunset") ?? "") / 1000;
    expect(Math.abs(sunset - node.now() - 90 * DAY)).toBeLessThan(10);
    expect((await response.arrayBuffer()).byteLength).toBe(method === "GET" ? 1000 : 0);
  }
});

test("OPTIONS and unsupported methods", async () => {
  const blob = "0".repeat(64);
  const methods = async (path: string) => {
    const response = await fetch(`https://media.test/${path}`, { method: "OPTIONS" });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-headers")).toBe("Authorization, *");
    expect(response.headers.get("access-control-expose-headers")).toContain("Allow");
    expect(response.headers.get("access-control-allow-methods")).toBe(
      response.headers.get("allow"),
    );
    return response.headers.get("allow");
  };
  expect(await methods(blob)).toBe("GET, PUT, DELETE, HEAD, OPTIONS");
  const mirror = await fetch(`https://media.test/${blob}`, { method: "POST" });
  expect([mirror.status, mirror.headers.get("allow")]).toEqual([
    405,
    "GET, PUT, DELETE, HEAD, OPTIONS",
  ]);
  for (const path of ["list/x", "upload", "mirror", "media", "report", "../node.sqlite", "0".repeat(63)])
    expect((await fetch(`https://media.test/${path}`)).status).toBe(404);
  const missing = await fetch(`https://media.test/${blob}`);
  expect([missing.status, missing.headers.get("access-control-allow-origin")]).toEqual([404, "*"]);
  expect(missing.headers.get("x-reason")).toBeTruthy();
});

test("PUT /<sha256> stores new blobs with 201 and known ones with 200", async () => {
  const data = randomBytes(500);
  const hash = hashOf(data);
  const [one, two] = await Promise.all([put(data), put(data)]);
  expect([one.status, two.status].toSorted()).toEqual([200, 201]);
  expect(((await one.json()) as BlobDescriptor).sha256).toBe(hash);
  expect((await put(data, {}, `${hash}?url=https://example.com`)).status).toBe(400);
});

test("wrong hashes are refused and nothing is kept", async () => {
  const before = files();
  const data = randomBytes(500);
  const other = hashOf(randomBytes(5));
  const Authorization = await token(newKey(), [...uploadTags(hashOf(data)), ["x", other]]);
  expect((await put(data, { headers: { Authorization } }, other)).status).toBe(409);
  const unrelated = { Authorization: await token(newKey(), uploadTags(other)) };
  expect((await put(data, { headers: unrelated })).status).toBe(401);
  expect(files()).toEqual(before);
  expect(uploadsInProgress()).toEqual([]);
});

test("wrong type, size and length are refused", async () => {
  const image = await put(randomBytes(10), { headers: { "Content-Type": "image/png" } });
  expect([image.status, await errorOf(image)]).toEqual([415, "unsupported_type"]);
  expect((await put(randomBytes(50_001))).status).toBe(413);
  expect((await put(randomBytes(50_000))).status).toBe(201);
  const data = randomBytes(10);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(data);
      controller.close();
    },
  });
  const headers = { Authorization: await token(newKey(), uploadTags(hashOf(data))) };
  expect((await put(data, { headers, body: stream })).status).toBe(411);
});

test("authorization is checked in every part", async () => {
  const data = randomBytes(100);
  const hash = hashOf(data);
  const key = newKey();
  const [t = [], x = [], expiration = []] = uploadTags(hash);
  const status = async (Authorization: string) =>
    (await put(data, { headers: { Authorization } })).status;
  const good = await token(key, [t, x, expiration]);

  const refused = [
    "Nostr e30",
    "Bearer abc",
    good.slice(0, -6),
    await token(key, [["t", "delete"], x, expiration]),
    await token(key, [t, expiration]),
    await token(key, [t, x]),
    await token(key, [t, x, expiration, ["server", "other.test"]]),
    await token(key, [t, x, expiration], { kind: 1 }),
  ];
  for (const header of refused) expect(await status(header)).toBe(401);
  const early = await token(key, [t, x, expiration], { created_at: node.now() + 5 });
  const late = await token(key, [t, x, ["expiration", String(node.now())]]);
  for (const Authorization of [early, late]) {
    const answer = await put(data, { headers: { Authorization } });
    expect([answer.status, await errorOf(answer)]).toEqual([401, "wrong_clock"]);
  }
  const noHeader = await fetch(`https://media.test/${hash}`, { method: "PUT", body: data });
  expect(noHeader.status).toBe(401);
  expect(await status(await token(key, [t, x, expiration, ["server", "media.test"]]))).toBe(201);
  const plainBase64 = Buffer.from(good.slice(6), "base64url").toString("base64");
  expect(await status(`Nostr ${plainBase64}`)).toBe(200);
});

test("a phone with a wrong clock uploads once it knows the right time", async () => {
  const other = createMedia();
  const address = { domain: other.config.domain, fetch: other.fetchFrom() };
  const uploadAt = (seconds: number, clockError = 0) => {
    other.timeShift = seconds;
    return new BlossomClient(address, clockError).upload(randomBytes(10), newKey());
  };
  for (const seconds of [-50, 9 * 60]) await uploadAt(seconds);
  for (const seconds of [-70, 11 * 60]) expect(await codeOf(uploadAt(seconds))).toBe("wrong_clock");
  for (const seconds of [-DAY, DAY]) await uploadAt(seconds, seconds);
});

test("an interrupted upload leaves nothing behind", async () => {
  const data = randomBytes(10_000);
  const before = files();
  const url = new URL(node.origin);
  const socket = await Bun.connect({
    hostname: url.hostname,
    port: Number(url.port),
    socket: { data() {} },
  });
  const Authorization = await token(newKey(), uploadTags(hashOf(data)));
  socket.write(
    `PUT /${hashOf(data)} HTTP/1.1\r\nHost: media.test\r\nContent-Length: 10000\r\nAuthorization: ${Authorization}\r\n\r\n`,
  );
  socket.write(data.subarray(0, 4000));
  await Bun.sleep(100);
  expect(uploadsInProgress()).toHaveLength(1);
  socket.end();
  await Bun.sleep(100);
  expect(uploadsInProgress()).toEqual([]);
  expect(files()).toEqual(before);
});

test("blobs expire 90 days after their last upload", async () => {
  const data = randomBytes(100);
  const key = newKey();
  const { sha256: hash, uploaded } = await media.upload(data, key);
  const upload = async () =>
    put(data, { headers: { Authorization: await token(key, uploadTags(hash)) } });
  try {
    node.timeShift = 80 * DAY;
    const again = await upload();
    expect(again.status).toBe(200);
    expect(((await again.json()) as BlobDescriptor).uploaded).toBeGreaterThan(uploaded);
    node.timeShift = 169 * DAY;
    expect(await media.find(hash)).not.toBeNull();
    node.timeShift = 171 * DAY;
    expect(await media.find(hash)).toBeNull();
    expect(files()).toContain(hash);
    node.cleanUp();
    expect(files()).toEqual([]);
    expect((await upload()).status).toBe(201);
  } finally {
    node.timeShift = 0;
  }
});

test("the oldest blobs make room for new ones", async () => {
  const small = createMedia({ MEDIA_MAX_BLOB_BYTES: "1000", MEDIA_MAX_TOTAL_BYTES: "3000" });
  const client = small.mediaClient();
  const hashes: string[] = [];
  for (let second = 0; second < 4; second++) {
    // A second apart, and in the past, because the client signs with the real time.
    small.timeShift = second - 10;
    hashes.push((await client.upload(randomBytes(1000), newKey())).sha256);
  }
  expect(files(small)).toEqual(hashes.slice(1).toSorted());
  expect(await client.find(hashes[0] ?? "")).toBeNull();
  small.timeShift = 0;
  await client.upload(randomBytes(10), newKey());
  expect(files(small)).toHaveLength(3);
});

test("files without a row and rows without a file are cleaned up at start", async () => {
  const other = createMedia();
  const client = other.mediaClient();
  const { sha256: kept } = await client.upload(randomBytes(10), newKey());
  writeFileSync(join(other.state, "blobs", "f".repeat(64)), "orphan");
  writeFileSync(join(other.state, "uploads", "partial"), "partial");
  await other.restart();
  expect(files(other)).toEqual([kept]);
  expect(readdirSync(join(other.state, "uploads"))).toEqual([]);
  expect(await client.find(kept)).not.toBeNull();
});

test("uploads are limited by count and bytes per IP, in parallel and after a restart", async () => {
  const limited = createMedia({ UPLOADS_PER_HOUR: "5", UPLOAD_BYTES_PER_DAY: "1000" });
  const upload = (size: number, ip: string) =>
    limited.mediaClient(ip).upload(randomBytes(size), newKey());
  // As many as one IP may have open at once.
  const three = (size: number, ip: string) =>
    outcomes(Array.from({ length: 3 }, () => upload(size, ip)));
  expect(await three(10, "192.0.2.1")).toEqual({ ok: 3 });
  expect(await three(10, "192.0.2.1")).toEqual({ ok: 2, rate_limited: 1 });
  expect(await three(400, "192.0.2.2")).toEqual({ ok: 2, rate_limited: 1 });
  await limited.restart();
  expect(await codeOf(upload(10, "192.0.2.1"))).toBe("rate_limited");
  expect(await codeOf(upload(400, "192.0.2.2"))).toBe("rate_limited");
});

/**
 * Raw requests on their own connections, which never read more than the start of the answer. Waits for the number of
 * answers that has to come at once.
 */
async function openMany(of: typeof node, count: number, ip: string, request: string, answers: number) {
  const statuses: string[] = [];
  const sockets = await Promise.all(
    Array.from({ length: count }, async () => {
      const socket = createConnection(Number(new URL(of.origin).port), "127.0.0.1");
      socket.on("error", () => {});
      await new Promise<void>((resolve) => socket.once("connect", () => resolve()));
      socket.once("data", (data) => {
        statuses.push(data.toString("latin1").slice(9, 12));
        socket.pause();
      });
      socket.write(request.replace("\r\n", `\r\nHost: media.test\r\nX-Forwarded-For: ${ip}\r\n`));
      return socket;
    }),
  );
  while (statuses.length < answers) await Bun.sleep(20);
  return {
    refused: statuses.filter((status) => status === "429").length,
    close: () => sockets.forEach((socket) => socket.destroy()),
  };
}

test("one IP cannot stop the downloads of others", async () => {
  // Larger than what the system buffers of a connection, or a download would be over without a reader.
  const size = 30_000_000;
  const busy = createMedia({ MEDIA_MAX_BLOB_BYTES: String(size) });
  const { sha256: hash } = await busy.mediaClient().upload(new Uint8Array(size), newKey());
  const start = (count: number, ip: string) =>
    openMany(busy, count, ip, `GET /${hash} HTTP/1.1\r\n\r\n`, count);
  const status = async (ip: string, method = "GET") => {
    const response = await busy.fetchFrom(ip)(`https://media.test/${hash}`, { method });
    await response.arrayBuffer();
    return response.status;
  };
  const slow = await start(15, "192.0.2.1");
  expect(slow.refused).toBe(5);
  expect([await status("192.0.2.1"), await status("192.0.2.1", "HEAD")]).toEqual([429, 200]);
  expect(await status("192.0.2.2")).toBe(200);

  const others = [];
  for (let host = 3; host <= 12; host++) others.push(await start(10, `192.0.2.${host}`));
  expect(others.map(({ refused }) => refused)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 10]);
  expect(await status("192.0.2.99")).toBe(429);

  for (const download of [slow, ...others]) download.close();
  const tenAtOnce = async () =>
    new Set(await Promise.all(Array.from({ length: 10 }, () => status("192.0.2.1"))));
  // The server needs a moment to notice the closed connections.
  while ((await tenAtOnce()).has(429)) await Bun.sleep(50);
  // Every place came back, also those of downloads that ended by themselves.
  for (let round = 0; round < 3; round++) expect(await tenAtOnce()).toEqual(new Set([200]));
}, 60_000);

test("open uploads are capped per IP and in total, and the refused ones are not counted", async () => {
  const busy = createMedia();
  const hash = "0".repeat(64);
  const Authorization = await token(newKey(), uploadTags(hash));
  const request = `PUT /${hash} HTTP/1.1\r\nContent-Length: 10000\r\nAuthorization: ${Authorization}\r\n\r\nabc`;
  const uploads = [];
  for (const [host, refused] of [2, 2, 2, 2, 5].entries())
    uploads.push(await openMany(busy, 5, `192.0.2.${host + 1}`, request, refused));
  expect(uploads.map(({ refused }) => refused)).toEqual([2, 2, 2, 2, 5]);
  expect(
    busy.query("SELECT sum(amount) AS n FROM counters WHERE key LIKE 'upload:count:%'"),
  ).toEqual([{ n: 12 }]);
  for (const upload of uploads) upload.close();
  await Bun.sleep(200);
  await busy.mediaClient("192.0.2.1").upload(randomBytes(10), newKey());
}, 60_000);

test("an upload that is already on the disk does not count twice against the free space", async () => {
  const other = createMedia();
  const { bavail, bsize } = statfsSync(other.state);
  const size = 100_000_000;
  // Leaves room for the upload and half as much again, whatever else happens on this disk.
  other.config.minFreeBytes = bavail * bsize - size * 1.5;
  other.config.maxBlobBytes = size;
  await other.mediaClient().upload(new Uint8Array(size), newKey());
  expect(other.logs.join("")).not.toContain("disk_low");
}, 20_000);

test("a nearly full disk gives up old blobs, then refuses uploads and tells the operator", async () => {
  const full = createMedia({ MEDIA_MIN_FREE_BYTES: "1000000000000000" });
  const old = "a".repeat(64);
  writeFileSync(join(full.state, "blobs", old), "old");
  const db = new Database(full.databaseFile);
  db.run("INSERT INTO blobs VALUES (?, 3, 'x', ?)", [old, full.now()]);
  db.close();
  full.cleanUp();
  expect(files(full)).toEqual([]);
  expect(full.logs.join("")).toContain("disk_low");
  const { status, code } = await refusal(full.mediaClient().upload(randomBytes(10), newKey()));
  expect([status, code]).toEqual([507, "insufficient_storage"]);
  expect(files(full)).toEqual([]);
});

test("neither disk nor logs ever hold an uploader or an IP", async () => {
  const server = createMedia();
  const ip = "198.51.100.77";
  const uploader = newKey();
  await server.mediaClient(ip).upload(randomBytes(100), uploader);
  await server.restart();
  expect(server.logs.join("")).toContain('"blob 201":1');
  for (const secret of [uploader.pubkey, ip]) expect(server.written()).not.toContain(secret);
});

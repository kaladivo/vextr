import { expect, test } from "bun:test";
import { join } from "node:path";
import { newKey, runExample } from "@vextr/server-kit/testing";

const folder = join(import.meta.dir, "..");

test("bad configuration ends the process with one clear line", async () => {
  const { child } = await runExample(folder, { MEDIA_MAX_TOTAL_BYTES: "10" });
  expect(await child.exited).toBe(1);
  expect(await new Response(child.stderr).text()).toBe(
    "Configuration error: MEDIA_MAX_BLOB_BYTES must not exceed MEDIA_MAX_TOTAL_BYTES\n",
  );
});

test("a port that is taken ends the process with one clear line", async () => {
  using other = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  const { child } = await runExample(folder, { PORT: String(other.port) });
  expect(await child.exited).toBe(1);
  expect(await new Response(child.stderr).text()).toBe(
    "Configuration error: PORT is already in use\n",
  );
});

test("starts alone with the example config, and SIGTERM lets a running request finish", async () => {
  const { child, origin } = await runExample(folder);
  let answer = "";
  const socket = await Bun.connect({
    hostname: "127.0.0.1",
    port: Number(new URL(await origin()).port),
    socket: { data: (_, data) => void (answer += data.toString()) },
  });
  const hash = new Bun.CryptoHasher("sha256").update("hello").digest("hex");
  const event = await newKey().signEvent({
    kind: 24242,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ["t", "upload"],
      ["x", hash],
      ["expiration", String(Math.floor(Date.now() / 1000) + 60)],
    ],
    content: "",
  });
  const token = Buffer.from(JSON.stringify(event)).toString("base64url");
  socket.write(
    `PUT /${hash} HTTP/1.1\r\nHost: media.example.org\r\nConnection: close\r\nContent-Length: 5\r\nAuthorization: Nostr ${token}\r\n\r\nhe`,
  );
  await Bun.sleep(100);
  child.kill("SIGTERM");
  await Bun.sleep(100);
  socket.write("llo");
  expect(await child.exited).toBe(0);
  expect(answer).toStartWith("HTTP/1.1 201");
}, 15_000);

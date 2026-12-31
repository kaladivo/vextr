import { expect, spyOn, test } from "bun:test";
import { BlossomClient, DirectoryClient, secretKeySigner, ServerError } from "../src";
import { expectOk, readBytes, retryWhenBusy } from "../src/http";

// HEAD answers have no body, so the code can be unknown.
const refused = (seconds: number) => new ServerError("s", 429, {}, seconds);

test("the client repeats a refused request, unless it would take too long", async () => {
  let calls = 0;
  const answer = await retryWhenBusy(async () => {
    if (++calls < 6) throw refused(0.001);
    return "done";
  });
  expect([answer, calls]).toEqual(["done", 6]);
  await expect(retryWhenBusy(() => Promise.reject(refused(3600)))).rejects.toThrow(ServerError);
});

test.each([
  ["7", 7],
  ["0", undefined],
  ["-1", undefined],
  ["Wed, 21 Oct 2026 07:28:00 GMT", undefined],
])("Retry-After: %s is read as %p", async (header, retryAfter) => {
  const response = new Response("", { status: 429, headers: { "Retry-After": header } });
  await expect(expectOk("s", response)).rejects.toMatchObject({ code: "unknown", retryAfter });
});

test("reading stops when a server sends more than it may", async () => {
  let sent = 0;
  const endless = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller) {
      sent += 1;
      controller.enqueue(new Uint8Array(10));
    },
  });
  expect(await readBytes(new Response(endless), 95)).toBeNull();
  expect(sent).toBeLessThan(15);
  expect(await readBytes(new Response("four"), 4)).toEqual(new TextEncoder().encode("four"));
});

test("the client gives up on a server that never answers", async () => {
  const silent = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) });
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  const quick = spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(50));
  try {
    const address = { domain: "silent.test", baseUrl: silent.url.origin };
    const directory = new DirectoryClient({ ...address, pubkey: "", oprfKeys: {} });
    const media = new BlossomClient(address);
    const requests = [
      directory.info(),
      directory.confirm("", "", ""),
      media.find(""),
      media.upload(new Uint8Array(1), secretKeySigner(new Uint8Array(32).fill(1))),
    ];
    for (const { reason } of (await Promise.allSettled(requests)) as PromiseRejectedResult[])
      expect(reason).toMatchObject({ name: "TimeoutError" });
  } finally {
    quick.mockRestore();
    await silent.stop(true);
  }
});

test("a photo server that stays silent is given up long before a slow one", async () => {
  const silent = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) });
  const media = new BlossomClient({ domain: "silent.test", baseUrl: silent.url.origin });
  try {
    await expect(media.download("", 1)).rejects.toThrow();
  } finally {
    await silent.stop(true);
  }
}, 15_000);

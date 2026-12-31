import { expect, spyOn, test } from "bun:test";
import { DirectoryClient, ServerError } from "../src";
import { retryWhenBusy } from "../src/http";

// HEAD answers have no body, so the code can be unknown.
const refused = (seconds: number) => new ServerError("s", 429, "unknown", "", seconds, undefined);

test("the client repeats a refused request, unless it would take too long", async () => {
  let calls = 0;
  const answer = await retryWhenBusy(async () => {
    if (++calls < 6) throw refused(0.001);
    return "done";
  });
  expect([answer, calls]).toEqual(["done", 6]);
  await expect(retryWhenBusy(() => Promise.reject(refused(3600)))).rejects.toThrow(ServerError);
});

test("the client gives up on a server that never answers", async () => {
  const silent = Bun.serve({ port: 0, fetch: () => new Promise<Response>(() => {}) });
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  const quick = spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(50));
  try {
    const client = new DirectoryClient({ domain: "silent.test", baseUrl: silent.url.origin, pubkey: "", oprfKeys: {} });
    await expect(client.info()).rejects.toThrow(expect.objectContaining({ name: "TimeoutError" }));
  } finally {
    quick.mockRestore();
    await silent.stop(true);
  }
});

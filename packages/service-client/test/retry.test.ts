import { expect, test } from "bun:test";
import { DirectoryClient, ServerError } from "../src";
import { expectOk, retryWhenBusy } from "../src/http";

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

test("every request has an end", async () => {
  const signals: (AbortSignal | null | undefined)[] = [];
  const client = new DirectoryClient({
    domain: "s.test",
    pubkey: "",
    oprfKeys: {},
    fetch: async (_url, init) => {
      signals.push(init?.signal);
      return new Response("", { status: 500 });
    },
  });
  await expect(client.info()).rejects.toThrow(ServerError);
  await expect(client.confirm("", "", "")).rejects.toThrow(ServerError);
  expect(signals).toEqual([expect.any(AbortSignal), expect.any(AbortSignal)]);
});

import { expect, test } from "bun:test";
import { codeOf, newKey, newPhone, outcomes, refusal } from "./support/clients";
import { TestNode } from "./support/node";
import { startPreludeStub } from "./support/preludeStub";

const stub = startPreludeStub();
const createNode = (env = {}) =>
  new TestNode({
    env: { OTP_PROVIDER: "prelude", PRELUDE_API_TOKEN: "sk_test_secret", ...env },
    preludeUrl: stub.url,
  });
const node = createNode({ SMS_PER_IP_HOUR: "100", SMS_PER_IP_DAY: "100" });

const providerError = (code: string, message = code) => ({
  code,
  message,
  type: "error",
  request_id: "req_1",
});

test("sends and checks a code", async () => {
  const directory = await node.directoryClient();
  const key = newKey();
  const phone = newPhone();
  const target = { type: "phone_number", value: phone.slice(4) };
  stub.calls.length = 0;

  const { session } = await directory.verifyPhone(phone, [key]);
  expect(await codeOf(directory.confirm(session, "000000", [key.pubkey]))).toBe("invalid_code");
  expect(await directory.confirm(session, "482913", [key.pubkey])).toHaveLength(1);
  expect(stub.calls).toEqual([
    {
      path: "/v2/verification",
      authorization: "Bearer sk_test_secret",
      body: { target, options: { preferred_channel: "sms", code_size: 6 } },
    },
    ...["000000", "482913"].map((code) => ({
      path: "/v2/verification/check",
      authorization: "Bearer sk_test_secret",
      body: { target, code },
    })),
  ]);
});

test("a retry status counts as sent", async () => {
  stub.answerNext({ status: 200, body: { id: "vrf_1", status: "retry" } });
  const directory = await node.directoryClient();
  expect(await directory.verifyPhone(newPhone(), [newKey()])).toHaveProperty("session");
});

test.each(["blocked", "challenged", "shadow_blocked"])(
  "HTTP 200 with status %s is not treated as sent",
  async (status) => {
    stub.answerNext({ status: 200, body: { id: "vrf_1", status, reason: "suspicious" } });
    const directory = await node.directoryClient();
    const error = await refusal(directory.verifyPhone(newPhone(), [newKey()]));
    expect([error.status, error.code]).toEqual([503, "sms_unavailable"]);
  },
);

test("an expired code is a wrong code", async () => {
  const directory = await node.directoryClient();
  const { session } = await directory.verifyPhone(newPhone(), [newKey()]);
  stub.answerNext({ status: 200, body: { status: "expired_or_not_found" } });
  expect(await codeOf(directory.confirm(session, "482913", []))).toBe("invalid_code");
});

test("an empty account alerts the operator without leaking anything", async () => {
  const other = createNode();
  const phone = newPhone();
  const message = `no credit for ${phone}`;
  stub.answerNext({ status: 402, body: providerError("insufficient_balance", message) });
  const directory = await other.directoryClient();
  expect(await codeOf(directory.verifyPhone(phone, [newKey()]))).toBe("sms_unavailable");
  expect(other.logs).toEqual(['{"alert":"prelude_402_insufficient_balance"}']);
});

test("a rejected number, broken answers and an unreachable provider", async () => {
  const directory = await node.directoryClient();
  const verify = () => codeOf(directory.verifyPhone(newPhone(), [newKey()]));
  stub.answerNext({ status: 400, body: providerError("invalid_phone_number") });
  expect(await verify()).toBe("invalid_identifier");
  stub.answerNext({ status: 400, body: providerError("channels_not_allowed") });
  expect(await verify()).toBe("sms_unavailable");
  stub.answerNext({ status: 502, body: "<html>" });
  expect(await verify()).toBe("sms_unavailable");
  stub.answerNext({ status: 200, body: "<html>" });
  expect(await verify()).toBe("sms_unavailable");

  const offline = new TestNode({
    env: { OTP_PROVIDER: "prelude", PRELUDE_API_TOKEN: "x" },
    preludeUrl: "http://127.0.0.1:1",
  });
  const cut = await offline.directoryClient();
  expect(await codeOf(cut.verifyPhone(newPhone(), [newKey()]))).toBe("sms_unavailable");
});

test("a 429 is passed on and no further call is made until Retry-After", async () => {
  const other = createNode();
  const directory = await other.directoryClient();
  stub.answerNext({
    status: 429,
    body: providerError("rate_limited"),
    headers: { "Retry-After": "1" },
  });
  const error = await refusal(directory.verifyPhone(newPhone(), [newKey()]));
  expect([error.status, error.code, error.retryAfter]).toEqual([503, "sms_unavailable", 1]);
  const callsBefore = stub.calls.length;
  expect(await codeOf(directory.verifyPhone(newPhone(), [newKey()]))).toBe("sms_unavailable");
  expect(stub.calls).toHaveLength(callsBefore);
  await Bun.sleep(1050);
  expect(await directory.verifyPhone(newPhone(), [newKey()])).toHaveProperty("session");
});

test("failed sends count, and parallel requests cannot buy extra ones", async () => {
  const other = createNode();
  const directory = await other.directoryClient();
  const phone = newPhone();
  const callsBefore = stub.calls.length;
  stub.answerNext({ status: 500, body: providerError("internal") });
  stub.answerNext({ status: 200, body: { status: "blocked" } });
  const calls = Array.from({ length: 8 }, () => directory.verifyPhone(phone, [newKey()]));
  expect(await outcomes(calls)).toEqual({ ok: 1, sms_unavailable: 2, rate_limited: 5 });
  expect(stub.calls).toHaveLength(callsBefore + 3);
});

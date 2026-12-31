import { expect, test } from "bun:test";
import { verifyEvent } from "nostr-tools/pure";
import { DAY, startOfDay, YEAR } from "@vextr/server-kit";
import type { NostrEvent } from "@vextr/service-client";
import {
  authorizationHeader,
  singleTag,
  type AttestationResponse,
} from "@vextr/service-client/wire";
import {
  attestPhone,
  authorizationFor,
  codeOf,
  errorOf,
  FAKE_CODE,
  newKey,
  newPhone,
  outcomes,
  postTo,
  sendSigned,
  type Mistakes,
} from "@vextr/server-kit/testing";
import { createVerifier } from "./createVerifier";

const node = createVerifier({ SMS_PER_DAY: "1000" });
let nextIp = 1;
/** Own IP per call, so the SMS limits stay out of the way. */
const client = () => node.directoryClient(`192.0.2.${nextIp++}`);

const post = (endpoint: string, body: object | string) => postTo(node, endpoint, body);

test("the document describes the verifier", async () => {
  const document = await (await client()).info();
  expect(document).toMatchObject({
    version: 3,
    domain: "verify.test",
    api: "https://verify.test/v1",
    attests: true,
    identifiers: ["tel", "nostr"],
    sms_countries: [],
    lifetime: 31536000,
    max_verified_age: 63072000,
    max_batch: 100,
  });
  expect(document).not.toHaveProperty("relays");
  expect(document.accepts).toEqual([{ domain: "verify.test", pubkey: document.pubkey }]);
  expect(Object.keys(document.oprf.keys).toSorted()).toEqual([
    "nostr/discovery/1",
    "tel/discovery/1",
  ]);
});

test("a confirmed code yields an attestation that only tells the day", async () => {
  const directory = await client();
  const key = newKey();
  const phone = newPhone();
  const { session, expires_at } = await directory.verifyPhone(phone, key);
  expect(expires_at).toBeGreaterThan(node.now());
  expect(Buffer.from(session, "base64url").includes(phone.slice(5))).toBe(false);

  const event = await directory.confirm(session, FAKE_CODE, key.pubkey);
  const today = startOfDay(node.now());
  expect(verifyEvent(event)).toBe(true);
  expect([event.kind, event.created_at]).toEqual([1599, today]);
  expect(event.tags).toEqual([
    ["p", key.pubkey],
    ["hash", expect.stringMatching(/^[0-9a-f]{64}$/)],
    ["domain", "verify.test"],
    ["scheme", "tel"],
    ["verified_at", String(today)],
    ["expiration", String(today + YEAR)],
  ]);
  expect(JSON.stringify(event)).not.toContain(phone.slice(5));
});

test("a finished session only repeats its answer, for an app that did not get it", async () => {
  const directory = await client();
  const key = newKey();
  const { session } = await directory.verifyPhone(newPhone(), key);
  const confirm = () => directory.confirm(session, FAKE_CODE, key.pubkey);
  const parallel = await Promise.allSettled([confirm(), confirm(), confirm()]);
  const attestations = parallel.flatMap((result) =>
    result.status === "fulfilled" ? [result.value.id] : [],
  );
  expect(new Set([...attestations, (await confirm()).id]).size).toBe(1);
  expect(await codeOf(directory.confirm(session, "999999", key.pubkey))).toBe("session_expired");
  node.timeShift += 601;
  try {
    expect(await codeOf(confirm())).toBe("session_expired");
  } finally {
    node.timeShift = 0;
  }
});

test("a session allows five attempts, also in parallel and after a restart", async () => {
  const directory = await client();
  const key = newKey();
  const { session } = await directory.verifyPhone(newPhone(), key);
  const guess = (code: string) => directory.confirm(session, code, key.pubkey);
  expect(await outcomes([guess("111111"), guess("222222"), guess("333333")])).toEqual({
    invalid_code: 3,
  });
  await node.restart();
  expect(
    await outcomes([guess("444444"), guess("555555"), guess("666666"), guess("777777")]),
  ).toEqual({ invalid_code: 2, too_many_attempts: 2 });
  expect(await codeOf(guess(FAKE_CODE))).toBe("too_many_attempts");
});

test("sessions expire and cannot be forged", async () => {
  const directory = await client();
  const { session } = await directory.verifyPhone(newPhone(), newKey());
  expect(await codeOf(directory.confirm(session, "12345", ""))).toBe("invalid_code");
  const forged = (session.startsWith("A") ? "B" : "A") + session.slice(1);
  expect(await codeOf(directory.confirm(forged, FAKE_CODE, ""))).toBe("session_expired");
  expect(await codeOf(directory.confirm("", FAKE_CODE, ""))).toBe("session_expired");
  node.timeShift += 601;
  try {
    expect(await codeOf(directory.confirm(session, FAKE_CODE, ""))).toBe("session_expired");
  } finally {
    node.timeShift = 0;
  }
});

test.each([
  ["tel:+420 601 000 000", "invalid_identifier"],
  ["tel:+4200601000000", "invalid_identifier"],
  ["tel:+42060100000", "invalid_identifier"],
  ["tel:420601000000", "invalid_identifier"],
  [`nostr:${"A".repeat(64)}`, "invalid_identifier"],
  ["mailto:a@example.com", "unsupported_identifier"],
  ["TEL:+420601000000", "unsupported_identifier"],
  // Each of these reaches the phone of another spelling.
  ["tel:+5215512345678", "invalid_identifier"],
  ["tel:+541123456789", "invalid_identifier"],
  ["tel:+3903471234567", "invalid_identifier"],
  ["tel:+972592123456", "invalid_identifier"],
  // Premium, toll-free, a landline and a satellite phone.
  ["tel:+420900123456", "invalid_identifier"],
  ["tel:+18005550100", "invalid_identifier"],
  ["tel:+420212345678", "invalid_identifier"],
  ["tel:+881612345678", "country_not_supported"],
])("%s is refused with %s", async (identifier, code) => {
  expect(await codeOf((await client()).verifyPhone(identifier, newKey()))).toBe(code);
});

test("mobile numbers of all countries get a code, unless the settings name some", async () => {
  const phones = ["tel:+420601000000", "tel:+43664123456", "tel:+12015550123"];
  const answers = async (server: typeof node) => {
    const directory = await server.directoryClient("192.0.2.200");
    return outcomes(phones.map((phone) => directory.verifyPhone(phone, newKey())));
  };
  expect(await answers(node)).toEqual({ ok: 3 });
  const austrian = createVerifier({ SMS_COUNTRIES: "+43" });
  expect(await answers(austrian)).toEqual({ ok: 1, country_not_supported: 2 });
  expect((await (await austrian.directoryClient("192.0.2.1")).info()).sms_countries).toEqual(["+43"]);
});

test("a challenge works once, also in parallel and after a restart", async () => {
  const key = newKey();
  const body = { identifier: newPhone(), key: key.pubkey };
  const Authorization = await authorizationFor(node, "verify", body, key);
  const verify = () => postTo(node, "verify", body, { Authorization });
  const statuses = (await Promise.all([verify(), verify(), verify()])).map(({ status }) => status);
  expect(statuses.toSorted()).toEqual([200, 401, 401]);
  await node.restart();
  expect(await errorOf(await verify())).toBe("invalid_challenge");
});

test("every part of the NIP-98 event is checked", async () => {
  const key = newKey();
  const body = { identifier: newPhone(), key: key.pubkey };
  const verify = async (mistakes: Mistakes, signer = key) => {
    const answer = await sendSigned(node, "verify", body, signer, mistakes);
    return [answer.status, answer.status === 200 ? "ok" : await errorOf(answer)];
  };
  const url = "https://verify.test/v1/verify";
  const wrong: Mistakes[] = [
    { kind: 22242 },
    ...[undefined, `${url}?x=1`, "https://verify.test/v1/renew", "https://other.test/v1/verify"].map(
      (u) => ({ tags: { u } }),
    ),
    ...[undefined, "GET", "post"].map((method) => ({ tags: { method } })),
    ...[undefined, "ab".repeat(32)].map((payload) => ({ tags: { payload } })),
  ];
  for (const mistakes of wrong) expect(await verify(mistakes)).toEqual([401, "unauthorized"]);
  for (const challenge of [undefined, "00".repeat(52)])
    expect(await verify({ tags: { challenge } })).toEqual([401, "invalid_challenge"]);
  expect(await verify({}, newKey())).toEqual([401, "unauthorized"]);

  const good = await authorizationFor(node, "verify", body, key);
  const event = JSON.parse(Buffer.from(good.slice(6), "base64").toString()) as NostrEvent;
  const forged = authorizationHeader({ ...event, sig: "0".repeat(128) });
  for (const Authorization of [forged, "Bearer abc", "Nostr e30", ""])
    expect(await errorOf(await postTo(node, "verify", body, { Authorization }))).toBe(
      "unauthorized",
    );
  expect((await postTo(node, "verify", body, { Authorization: good })).status).toBe(200);
});

test("a request dated more than ten minutes wrong has its own error", async () => {
  const key = newKey();
  const verify = (minutes: number) => {
    const body = { identifier: newPhone(), key: key.pubkey };
    return sendSigned(node, "verify", body, key, { created_at: node.now() + minutes * 60 });
  };
  for (const minutes of [-11, 11]) {
    const answer = await verify(minutes);
    expect([answer.status, await errorOf(answer)]).toEqual([401, "wrong_clock"]);
  }
  for (const minutes of [-9, 9]) expect((await verify(minutes)).status).toBe(200);
});

test("a challenge expires after five minutes", async () => {
  const key = newKey();
  const body = { identifier: newPhone(), key: key.pubkey };
  const Authorization = await authorizationFor(node, "verify", body, key);
  node.timeShift += 301;
  try {
    expect(await errorOf(await postTo(node, "verify", body, { Authorization }))).toBe(
      "invalid_challenge",
    );
  } finally {
    node.timeShift = 0;
  }
});

test("broken requests get JSON errors with CORS", async () => {
  expect(await errorOf(await post("confirm", "{"))).toBe("invalid_request");
  expect(await errorOf(await post("confirm", "[]"))).toBe("invalid_request");
  expect(await errorOf(await post("verify", "x".repeat(70_000)))).toBe("too_large");
  const wrongMethod = await node.fetchFrom()("https://verify.test/v1/verify");
  expect(wrongMethod.status).toBe(405);
  expect(wrongMethod.headers.get("allow")).toBe("POST, OPTIONS");
  expect(wrongMethod.headers.get("access-control-allow-origin")).toBe("*");
  const preflight = await node.fetchFrom()("https://verify.test/v1/verify", { method: "OPTIONS" });
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("access-control-allow-headers")).toContain("*");
});

test("renewing keeps the verification date and stops after two years", async () => {
  const directory = await client();
  const key = newKey();
  const phone = newPhone();
  const first = await attestPhone(directory, phone, key);
  const verifiedAt = Number(singleTag(first, "verified_at"));
  const renew = (attestation: unknown, identifier = phone, signer = key) =>
    sendSigned(node, "renew", { identifier, attestation }, signer);
  const renewed = async (attestation: NostrEvent) =>
    ((await (await renew(attestation)).json()) as AttestationResponse).attestation;
  try {
    node.timeShift = YEAR - DAY;
    const second = await renewed(first);
    expect(singleTag(second, "verified_at")).toBe(String(verifiedAt));
    expect(singleTag(second, "hash")).toBe(singleTag(first, "hash"));
    expect(second.created_at).toBe(startOfDay(node.now()));
    expect(Number(singleTag(second, "expiration"))).toBe(second.created_at + YEAR);

    expect(await errorOf(await renew(first, newPhone()))).toBe("invalid_attestation");
    expect(await errorOf(await renew(first, phone, newKey()))).toBe("unauthorized");
    expect(await errorOf(await renew({ ...first, sig: "0".repeat(128) }))).toBe(
      "invalid_attestation",
    );

    node.timeShift = YEAR + DAY;
    expect(await errorOf(await renew(first))).toBe("invalid_attestation");
    const last = await renewed(second);
    expect(Number(singleTag(last, "expiration"))).toBe(verifiedAt + 2 * YEAR);
    node.timeShift = 2 * YEAR;
    expect(await errorOf(await renew(last))).toBe("invalid_attestation");
  } finally {
    node.timeShift = 0;
  }
});

test("of two verifications on one day the later one wins", async () => {
  const directory = await client();
  const [former, next] = [newKey(), newKey()];
  const phone = newPhone();
  const old = await attestPhone(directory, phone, former);
  const newer = await attestPhone(directory, phone, next);
  const secondLater = Number(singleTag(old, "verified_at")) + 1;
  expect(singleTag(newer, "verified_at")).toBe(String(secondLater));
  expect(newer.created_at).toBe(secondLater);
  expect(await codeOf(directory.renew(phone, old, former))).toBe("invalid_attestation");
  expect(await directory.renew(phone, newer, next)).toMatchObject({ created_at: secondLater });
});

test("the client's renew works", async () => {
  const directory = await client();
  const key = newKey();
  const phone = newPhone();
  const attestation = await attestPhone(directory, phone, key);
  expect(singleTag(await directory.renew(phone, attestation, key), "p")).toBe(key.pubkey);
});

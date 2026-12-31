import { expect, test } from "bun:test";
import { randomBytes } from "@noble/hashes/utils.js";
import { verifyEvent } from "nostr-tools/pure";
import { signEvent, singleTag, type EventTemplate } from "@vextr/service-client/wire";
import {
  attestPhone,
  codeOf,
  errorOf,
  FAKE_CODE,
  newKey,
  newPhone,
  outcomes,
} from "@vextr/server-kit/testing";
import { createVerifier } from "./createVerifier";

const node = createVerifier({
  SMS_PER_DAY: "1000",
  DISCOVERY_RELAYS: "wss://inbox.test",
  OFFER_RELAYS: "wss://offers.test",
});
let nextIp = 1;
/** Own IP per call, so the SMS limits stay out of the way. */
const client = () => node.directoryClient(`192.0.2.${nextIp++}`);

const post = async (endpoint: string, body: unknown): Promise<Response> =>
  node.fetchFrom()(`https://verify.test/v1/${endpoint}`, {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

async function challengeEvent(identifier: string, change: Partial<EventTemplate> = {}) {
  const { challenge } = (await (await post("challenge", {})).json()) as { challenge: string };
  return signEvent(
    {
      kind: 22299,
      created_at: node.now(),
      tags: [
        ["challenge", challenge],
        ["i", identifier],
        ["domain", "verify.test"],
      ],
      content: "",
      ...change,
    },
    randomBytes(32),
  );
}

test("the document describes the verifier", async () => {
  const document = await (await client()).info();
  expect(document).toMatchObject({
    version: 2,
    domain: "verify.test",
    api: "https://verify.test/v1",
    attests: true,
    identifiers: ["tel", "nostr"],
    sms_countries: ["+420", "+421"],
    lifetime: 31536000,
    max_verified_age: 63072000,
    max_keys: 5,
    max_batch: 100,
    relays: { discovery: ["wss://inbox.test"], offers: ["wss://offers.test"] },
  });
  expect(document.accepts).toEqual([{ domain: "verify.test", pubkey: document.pubkey }]);
  expect(Object.keys(document.oprf.keys).toSorted()).toEqual([
    "nostr/discovery/1",
    "tel/discovery/1",
  ]);
});

test("a confirmed code yields one attestation per key", async () => {
  const directory = await client();
  const keys = [newKey(), newKey(), newKey()];
  const phone = newPhone();
  const { session, expires_at } = await directory.verifyPhone(phone, keys);
  expect(expires_at).toBeGreaterThan(node.now());
  expect(Buffer.from(session, "base64url").includes(phone.slice(5))).toBe(false);

  const pubkeys = keys.map((key) => key.pubkey);
  const attestations = await directory.confirm(session, FAKE_CODE, pubkeys);
  expect(attestations.map((event) => singleTag(event, "p"))).toEqual(pubkeys);
  expect(new Set(attestations.map((event) => singleTag(event, "hash"))).size).toBe(1);
  for (const event of attestations) {
    expect(verifyEvent(event)).toBe(true);
    expect(event.kind).toBe(1599);
    expect(event.tags.map(([name]) => name)).toEqual([
      "p",
      "hash",
      "domain",
      "scheme",
      "verified_at",
      "expiration",
    ]);
    expect(singleTag(event, "scheme")).toBe("tel");
    expect(Number(singleTag(event, "expiration"))).toBe(event.created_at + 31536000);
    expect(JSON.stringify(event)).not.toContain(phone.slice(5));
  }
});

test("a finished session only repeats its answer, for an app that did not get it", async () => {
  const directory = await client();
  const key = newKey();
  const { session } = await directory.verifyPhone(newPhone(), [key]);
  const confirm = () => directory.confirm(session, FAKE_CODE, [key.pubkey]);
  const answer = await confirm();
  expect(await Promise.all([confirm(), confirm()])).toEqual([answer, answer]);
  expect(await codeOf(directory.confirm(session, "999999", [key.pubkey]))).toBe("session_expired");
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
  const { session } = await directory.verifyPhone(newPhone(), [key]);
  const guess = (code: string) => directory.confirm(session, code, [key.pubkey]);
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
  const { session } = await directory.verifyPhone(newPhone(), [newKey()]);
  expect(await codeOf(directory.confirm(session, "12345", []))).toBe("invalid_code");
  const forged = (session.startsWith("A") ? "B" : "A") + session.slice(1);
  expect(await codeOf(directory.confirm(forged, FAKE_CODE, []))).toBe("session_expired");
  expect(await codeOf(directory.confirm("", FAKE_CODE, []))).toBe("session_expired");
  node.timeShift += 601;
  try {
    expect(await codeOf(directory.confirm(session, FAKE_CODE, []))).toBe("session_expired");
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
  ["tel:+436601234567", "country_not_supported"],
])("%s is refused with %s", async (identifier, code) => {
  expect(await codeOf((await client()).verifyPhone(identifier, [newKey()]))).toBe(code);
});

test("the number of keys is limited and keys must differ", async () => {
  const directory = await client();
  const key = newKey();
  expect(await codeOf(directory.verifyPhone(newPhone(), Array.from({ length: 6 }, newKey)))).toBe(
    "too_many_keys",
  );
  expect(await codeOf(directory.verifyPhone(newPhone(), [key, key]))).toBe("invalid_request");
  expect(await codeOf(directory.verifyPhone(newPhone(), []))).toBe("invalid_request");
});

test("a challenge works once, also in parallel and after a restart", async () => {
  const identifier = newPhone();
  const request = { identifier, challenges: [await challengeEvent(identifier)] };
  const statuses = await Promise.all(
    [1, 2, 3].map(async () => (await post("verify", request)).status),
  );
  expect(statuses.toSorted()).toEqual([200, 400, 400]);
  await node.restart();
  expect(await errorOf(await post("verify", request))).toBe("invalid_challenge");
});

test("wrong challenge responses are refused", async () => {
  const identifier = newPhone();
  const verify = async (event: unknown) =>
    errorOf(await post("verify", { identifier, challenges: [event] }));
  const good = await challengeEvent(identifier);
  const [challenge = [], i = [], domain = []] = good.tags;
  const withTags = (...tags: string[][]) => challengeEvent(identifier, { tags });

  expect(await verify({ ...good, sig: "0".repeat(128) })).toBe("invalid_signature");
  expect(await verify({ ...good, id: "0".repeat(64) })).toBe("invalid_signature");
  expect(await verify({ ...good, tags: "x" })).toBe("invalid_request");
  expect(await verify(await challengeEvent(identifier, { kind: 1 }))).toBe("invalid_challenge");
  for (const created_at of [node.now() - 700, node.now() + 700])
    expect(await verify(await challengeEvent(identifier, { created_at }))).toBe(
      "invalid_challenge",
    );
  expect(await verify(await withTags(challenge, i))).toBe("invalid_challenge");
  expect(await verify(await withTags(challenge, i, ["domain", "other.test"]))).toBe(
    "invalid_challenge",
  );
  expect(await verify(await withTags(challenge, ["i", newPhone()], domain))).toBe(
    "invalid_challenge",
  );
  expect(await verify(await withTags(challenge, i, ["i", newPhone()], domain))).toBe(
    "invalid_challenge",
  );
  expect(await verify(await withTags(["challenge", "00".repeat(52)], i, domain))).toBe(
    "invalid_challenge",
  );
  expect(await verify(good)).not.toBe("invalid_challenge");
});

test("a challenge expires after five minutes", async () => {
  const identifier = newPhone();
  const event = await challengeEvent(identifier);
  node.timeShift += 301;
  try {
    expect(await errorOf(await post("verify", { identifier, challenges: [event] }))).toBe(
      "invalid_challenge",
    );
  } finally {
    node.timeShift = 0;
  }
});

test("broken requests get JSON errors with CORS", async () => {
  expect(await errorOf(await post("verify", "{"))).toBe("invalid_request");
  expect(await errorOf(await post("verify", "[]"))).toBe("invalid_request");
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
  const year = 31536000;
  try {
    node.timeShift = year - 100;
    // The client signs with the real time, so the renewal request itself is made by hand.
    const renew = async (attestation: unknown, identifier = phone, signer = key) => {
      const { challenge } = (await (await post("challenge", {})).json()) as { challenge: string };
      const event = await signer.signEvent({
        kind: 22299,
        created_at: node.now(),
        tags: [
          ["challenge", challenge],
          ["i", identifier],
          ["domain", "verify.test"],
        ],
        content: "",
      });
      return post("renew", { identifier, attestation, challenge: event });
    };
    const answer = (await (await renew(first)).json()) as { attestations: (typeof first)[] };
    const renewed = answer.attestations[0] ?? first;
    expect(singleTag(renewed, "verified_at")).toBe(String(verifiedAt));
    expect(singleTag(renewed, "hash")).toBe(singleTag(first, "hash"));
    expect(Number(singleTag(renewed, "expiration"))).toBe(node.now() + year);

    expect(await errorOf(await renew(first, newPhone()))).toBe("invalid_attestation");
    expect(await errorOf(await renew(first, phone, newKey()))).toBe("invalid_challenge");
    expect(await errorOf(await renew({ ...first, sig: "0".repeat(128) }))).toBe(
      "invalid_attestation",
    );

    node.timeShift = year + 1000;
    expect(await errorOf(await renew(first))).toBe("invalid_attestation");
    const second = (await (await renew(renewed)).json()) as { attestations: (typeof first)[] };
    const last = second.attestations[0];
    expect(Number(last && singleTag(last, "expiration"))).toBe(verifiedAt + 2 * year);
    node.timeShift = 2 * year + 1;
    expect(await errorOf(await renew(last))).toBe("invalid_attestation");
  } finally {
    node.timeShift = 0;
  }
});

test("the client's renew works", async () => {
  const directory = await client();
  const key = newKey();
  const phone = newPhone();
  const attestation = await attestPhone(directory, phone, key);
  expect(singleTag(await directory.renew(phone, attestation, key), "p")).toBe(key.pubkey);
});

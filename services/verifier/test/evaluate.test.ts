import { expect, test } from "bun:test";
import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { DAY, deriveIdentity, HOUR, WEEK } from "@vextr/server-kit";
import {
  attestPhone,
  codeOf,
  authorizationFor,
  errorOf,
  FAKE_CODE,
  forgeAttestation,
  newKey,
  newPhone,
  outcomes,
  phoneBatch,
  postTo,
  refusal,
  sendSigned,
} from "@vextr/server-kit/testing";
import { lookUpContacts, type NostrEvent, type Signer } from "@vextr/service-client";
import {
  discoveryHash,
  fromBase64,
  singleTag,
  toBase64,
  type Batch,
  type EvaluateResponse,
  type SessionResponse,
} from "@vextr/service-client/wire";
import { createVerifier } from "./createVerifier";

const node = createVerifier({
  CONCURRENT_BATCHES: "50",
  SMS_PER_IP_HOUR: "100",
  SMS_PER_IP_DAY: "100",
});
const { voprf } = ristretto255_oprf;
const payload = phoneBatch;

async function verifiedUser() {
  const directory = await node.directoryClient();
  const key = newKey();
  const phone = newPhone();
  return { directory, key, phone, attestation: await attestPhone(directory, phone, key) };
}

const send = (body: object, key: Signer) => sendSigned(node, "evaluate", body, key);

test("blinding, noble's own proof check and finalizing give the attested hash", async () => {
  const { directory, key, phone, attestation } = await verifiedUser();
  const input = utf8ToBytes(phone);
  const blindedInput = voprf.blind(input);
  const request: Batch = { scheme: "tel", blinded: [toBase64(blindedInput.blinded)] };
  const answer = await directory.evaluate(request, attestation, key);
  expect(answer.remaining).toBe(1000);
  const output = voprf.finalize(
    input,
    blindedInput.blind,
    fromBase64(answer.evaluated[0] ?? "") ?? new Uint8Array(),
    blindedInput.blinded,
    directory.pinnedOprfKey("tel").publicKey,
    fromBase64(answer.proof) ?? new Uint8Array(),
  );
  expect(discoveryHash("verify.test", output)).toBe(singleTag(attestation, "hash") ?? "");
});

test("npub contacts can be looked up with either kind of attestation", async () => {
  const { directory, key, attestation } = await verifiedUser();
  const friend = newKey();
  const published = await directory.verifyNostr(friend, newKey().pubkey);
  const source = { directory, attestation, key };
  for await (const [contact] of lookUpContacts([source], [`nostr:${friend.pubkey}`]))
    expect(contact?.answers[0]?.discoveryHash).toBe(singleTag(published, "hash"));
});

test("phone lookups need a verified phone number", async () => {
  const directory = await node.directoryClient();
  const [owner, key] = [newKey(), newKey()];
  const nostrOnly = await directory.verifyNostr(owner, key.pubkey);
  expect(await codeOf(directory.evaluate(payload(1), nostrOnly, key))).toBe("invalid_attestation");
});

test("only its own attestations count", async () => {
  const directory = await node.directoryClient();
  const key = newKey();
  const evaluate = (event: NostrEvent) => directory.evaluate(payload(1), event, key);
  const own = deriveIdentity(node.config.seed);
  expect((await evaluate(forgeAttestation(own, key.pubkey, {}))).remaining).toBe(1000);
  const foreign = [
    forgeAttestation(randomBytes(32), key.pubkey, {}),
    forgeAttestation(randomBytes(32), key.pubkey, { domain: "other.test" }),
    forgeAttestation(own, key.pubkey, { domain: "other.test" }),
  ];
  for (const event of foreign) expect(await codeOf(evaluate(event))).toBe("invalid_attestation");
});

test("who gets a number takes over its lookups and renewals from the former holder", async () => {
  const { directory, key, phone, attestation } = await verifiedUser();
  await directory.evaluate(payload(5), attestation, key);
  const next = newKey();
  try {
    node.timeShift = DAY;
    const claim = { identifier: phone, key: next.pubkey };
    const answered = await sendSigned(node, "verify", claim, next);
    const { session } = (await answered.json()) as SessionResponse;
    const newer = await directory.confirm(session, FAKE_CODE, next.pubkey);
    node.cleanUp();
    await node.restart();

    const refused = await send({ ...payload(1), attestation }, key);
    expect([refused.status, await errorOf(refused)]).toEqual([403, "invalid_attestation"]);
    const renewal = await sendSigned(node, "renew", { identifier: phone, attestation }, key);
    expect(await errorOf(renewal)).toBe("invalid_attestation");
    // The same number has one quota, so verifying again does not fill it up at once.
    const answer = await send({ ...payload(1), attestation: newer }, next);
    expect((await answer.json()) as EvaluateResponse).toMatchObject({ remaining: 995 });
  } finally {
    node.timeShift = 0;
  }
});

test("a signature is good for one request, one key and one use", async () => {
  const { directory, key, attestation } = await verifiedUser();
  const body = { ...payload(2), attestation };
  const Authorization = await authorizationFor(node, "evaluate", body, key);
  const sendAgain = (text: object) => postTo(node, "evaluate", text, { Authorization });
  expect(await errorOf(await sendAgain({ ...payload(2), attestation }))).toBe("unauthorized");
  expect(await codeOf(directory.evaluate(payload(2), attestation, newKey()))).toBe("unauthorized");

  const statuses = await Promise.all([1, 2, 3].map(async () => (await sendAgain(body)).status));
  expect(statuses.toSorted()).toEqual([200, 401, 401]);
  await node.restart();
  expect(await errorOf(await sendAgain(body))).toBe("invalid_challenge");
  const { remaining } = await directory.evaluate(payload(1), attestation, key);
  expect(remaining).toBe(998);
});

test("malformed batches are refused", async () => {
  const { directory, key, attestation } = await verifiedUser();
  const good = payload(1);
  const evaluate = (change: Record<string, unknown>) =>
    codeOf(directory.evaluate({ ...good, ...change } as Batch, attestation, key));
  const refused = [
    { blinded: [] },
    { blinded: payload(101).blinded },
    { blinded: ["AAAA"] },
    { blinded: [1] },
    { blinded: [toBase64(new Uint8Array(32))] },
    { blinded: [toBase64(new Uint8Array(32).fill(255))] },
    { blinded: [`${good.blinded[0]}\n`] },
    { scheme: "mailto" },
  ];
  for (const change of refused) expect(await evaluate(change)).toBe("invalid_request");
});

test("the quota holds for parallel requests, other keys and restarts, and refills", async () => {
  const { directory, key, phone, attestation } = await verifiedUser();
  await directory.evaluate(payload(1), attestation, key);
  const ask = () => directory.evaluate(payload(100), attestation, key);
  expect(await outcomes(Array.from({ length: 12 }, ask))).toEqual({ ok: 10, quota_exceeded: 2 });
  await node.restart();
  const error = await refusal(ask());
  expect([error.status, error.code, error.remaining]).toEqual([429, "quota_exceeded", 0]);
  expect(error.retryAfter).toBeGreaterThan(WEEK - 60);

  const secondKey = newKey();
  const secondAttestation = await attestPhone(directory, phone, secondKey);
  expect(await codeOf(directory.evaluate(payload(1), secondAttestation, secondKey))).toBe(
    "quota_exceeded",
  );
});

test("many people looking up contacts at the same moment all get an answer", async () => {
  const busy = createVerifier({ SMS_PER_IP_HOUR: "100", SMS_PER_IP_DAY: "100" });
  const lookups = Array.from({ length: 10 }, async () => {
    const directory = await busy.directoryClient();
    const key = newKey();
    const attestation = await attestPhone(directory, newPhone(), key);
    return directory.evaluate(payload(20), attestation, key);
  });
  expect(await outcomes(lookups)).toEqual({ ok: 10 });
});

test("repeating a batch within an hour is free, a refused batch costs nothing", async () => {
  const { directory, key, attestation } = await verifiedUser();
  const batch = payload(5);
  const remaining = async (body: Batch) =>
    (await directory.evaluate(body, attestation, key)).remaining;
  const invalid = toBase64(new Uint8Array(32).fill(255));
  const broken = { ...batch, blinded: [...batch.blinded, invalid] };
  expect(await codeOf(directory.evaluate(broken, attestation, key))).toBe("invalid_request");

  expect(await remaining(batch)).toBe(996);
  expect(await remaining(batch)).toBe(996);
  await node.restart();
  expect(await remaining(batch)).toBe(996);
  expect(await remaining({ ...batch, scheme: "nostr" })).toBe(991);
  expect(await remaining(payload(5))).toBe(986);

  const other = await verifiedUser();
  expect((await directory.evaluate(batch, other.attestation, other.key)).remaining).toBe(996);

  try {
    node.timeShift = HOUR;
    node.cleanUp();
    const answer = await send({ ...batch, attestation }, key);
    expect((await answer.json()) as EvaluateResponse).toMatchObject({ remaining: 981 });
  } finally {
    node.timeShift = 0;
  }
});

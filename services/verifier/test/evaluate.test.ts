import { expect, test } from "bun:test";
import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { deriveIdentity, HOUR, WEEK } from "@vextr/server-kit";
import {
  attestPhone,
  codeOf,
  errorOf,
  forgeAttestation,
  newKey,
  newPhone,
  outcomes,
  phoneBatch,
  refusal,
} from "@vextr/server-kit/testing";
import { lookUpContacts, type NostrEvent, type Signer } from "@vextr/service-client";
import {
  discoveryHash,
  evaluatePayloadHash,
  fromBase64,
  singleTag,
  toBase64,
  type EvaluatePayload,
  type EvaluateResponse,
} from "@vextr/service-client/wire";
import { createVerifier } from "./createVerifier";

const node = createVerifier({
  CONCURRENT_BATCHES: "50",
  SMS_PER_IP_HOUR: "100",
  SMS_PER_IP_DAY: "100",
});
const { voprf } = ristretto255_oprf;
const payload = (count: number) => phoneBatch(count, "discovery");

async function verifiedUser() {
  const directory = await node.directoryClient();
  const key = newKey();
  const phone = newPhone();
  return { directory, key, phone, attestation: await attestPhone(directory, phone, key) };
}

async function authFor(body: EvaluatePayload, key: Signer): Promise<NostrEvent> {
  const answer = await node.fetchFrom()("https://verify.test/v1/challenge", { method: "POST" });
  const { challenge } = (await answer.json()) as { challenge: string };
  return key.signEvent({
    kind: 22299,
    created_at: node.now(),
    tags: [
      ["challenge", challenge],
      ["domain", "verify.test"],
      ["payload", evaluatePayloadHash(body)],
    ],
    content: "",
  });
}

const send = (body: object) =>
  node.fetchFrom()("https://verify.test/v1/evaluate", {
    method: "POST",
    body: JSON.stringify(body),
  });

test("blinding, noble's own proof check and finalizing give the attested hash", async () => {
  const { directory, key, phone, attestation } = await verifiedUser();
  const input = utf8ToBytes(phone);
  const blindedInput = voprf.blind(input);
  const request: EvaluatePayload = {
    scheme: "tel",
    purposes: ["discovery"],
    blinded: [toBase64(blindedInput.blinded)],
  };
  const { results, remaining } = await directory.evaluate(request, attestation, key);
  expect(remaining).toBe(999);

  const result = results.discovery;
  expect(result?.key).toBe("tel/discovery/1");
  const output = voprf.finalize(
    input,
    blindedInput.blind,
    fromBase64(result?.evaluated[0] ?? "") ?? new Uint8Array(),
    blindedInput.blinded,
    directory.pinnedOprfKey("tel/discovery/1"),
    fromBase64(result?.proof ?? "") ?? new Uint8Array(),
  );
  expect(discoveryHash("verify.test", output)).toBe(singleTag(attestation, "hash") ?? "");
});

test("contact circles cannot be looked up, there is no key for them", async () => {
  const { directory, key, attestation } = await verifiedUser();
  const { oprf } = await directory.info();
  expect(Object.keys(oprf.keys)).toEqual(["tel/discovery/1", "nostr/discovery/1"]);
  const refused: EvaluatePayload[] = [
    phoneBatch(1, "circle"),
    { ...payload(1), purposes: ["discovery", "circle"] },
    { ...payload(1), scheme: "nostr", purposes: ["circle"] },
  ];
  for (const body of refused) {
    const { code, message } = await refusal(directory.evaluate(body, attestation, key));
    expect([code, message]).toEqual([
      "invalid_request",
      `This server has no key for ${body.scheme} circle`,
    ]);
  }
  expect((await directory.evaluate(payload(1), attestation, key)).remaining).toBe(999);
});

test("npub contacts can be looked up with either kind of attestation", async () => {
  const { directory, key, attestation } = await verifiedUser();
  const friend = newKey();
  const [published] = await directory.verifyNostr(friend, [newKey()]);
  const source = { directory, purposes: ["discovery" as const], attestation, key };
  for await (const [contact] of lookUpContacts([source], [`nostr:${friend.pubkey}`]))
    expect(contact?.answers[0]?.discoveryHash).toBe(published && singleTag(published, "hash"));
});

test("phone lookups need a verified phone number", async () => {
  const directory = await node.directoryClient();
  const [owner, key] = [newKey(), newKey()];
  const [nostrOnly] = await directory.verifyNostr(owner, [key]);
  if (!nostrOnly) throw new Error("no attestation");
  expect(await codeOf(directory.evaluate(payload(1), nostrOnly, key))).toBe("invalid_attestation");
});

test("only its own attestations count", async () => {
  const directory = await node.directoryClient();
  const key = newKey();
  const evaluate = (event: NostrEvent) => directory.evaluate(payload(1), event, key);
  const own = deriveIdentity(node.config.seed);
  expect((await evaluate(forgeAttestation(own, key.pubkey, {}))).remaining).toBe(999);
  const foreign = [
    forgeAttestation(randomBytes(32), key.pubkey, {}),
    forgeAttestation(randomBytes(32), key.pubkey, { domain: "other.test" }),
    forgeAttestation(own, key.pubkey, { domain: "other.test" }),
  ];
  for (const event of foreign) expect(await codeOf(evaluate(event))).toBe("invalid_attestation");
});

test("renewal is refused past the maximum age even if the attestation is still valid", async () => {
  const key = newKey();
  const phone = newPhone();
  const directory = await node.directoryClient();
  const real = await attestPhone(directory, phone, key);
  const old = forgeAttestation(deriveIdentity(node.config.seed), key.pubkey, {
    hash: singleTag(real, "hash") ?? "",
    verified_at: String(node.now() - 63072000),
  });
  expect(await codeOf(directory.renew(phone, old, key))).toBe("renewal_refused");
});

test("authorization is bound to the key, the payload and one use", async () => {
  const { directory, key, attestation } = await verifiedUser();
  const body = payload(2);
  const auth = await authFor(body, key);
  expect(await errorOf(await send({ ...payload(2), attestation, auth }))).toBe("invalid_challenge");
  expect(
    await errorOf(await send({ ...body, scheme: "nostr", attestation, auth })),
  ).toBe("invalid_challenge");
  expect(await codeOf(directory.evaluate(body, attestation, newKey()))).toBe("invalid_challenge");

  const statuses = await Promise.all(
    [1, 2, 3].map(async () => (await send({ ...body, attestation, auth })).status),
  );
  expect(statuses.toSorted()).toEqual([200, 400, 400]);
  await node.restart();
  expect(await errorOf(await send({ ...body, attestation, auth }))).toBe("invalid_challenge");
  const { remaining } = await directory.evaluate(payload(1), attestation, key);
  expect(remaining).toBe(997);
});

test("malformed batches are refused", async () => {
  const { directory, key, attestation } = await verifiedUser();
  const good = payload(1);
  const evaluate = (change: Record<string, unknown>) =>
    codeOf(directory.evaluate({ ...good, ...change } as EvaluatePayload, attestation, key));
  const refused = [
    { blinded: [] },
    { blinded: payload(101).blinded },
    { blinded: ["AAAA"] },
    { blinded: [1] },
    { blinded: [toBase64(new Uint8Array(32))] },
    { blinded: [toBase64(new Uint8Array(32).fill(255))] },
    { blinded: [`${good.blinded[0]}\n`] },
    { purposes: [] },
    { purposes: ["discovery", "discovery"] },
    { purposes: ["other"] },
    { scheme: "mailto" },
  ];
  for (const change of refused) expect(await evaluate(change)).toBe("invalid_request");
});

test("the quota holds for parallel requests, other keys and restarts, and refills", async () => {
  const { directory, key, phone, attestation } = await verifiedUser();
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
  const remaining = async (body: EvaluatePayload) =>
    (await directory.evaluate(body, attestation, key)).remaining;
  const invalid = toBase64(new Uint8Array(32).fill(255));
  const broken = { ...batch, blinded: [...batch.blinded, invalid] };
  expect(await codeOf(directory.evaluate(broken, attestation, key))).toBe("invalid_request");

  expect(await remaining(batch)).toBe(995);
  expect(await remaining(batch)).toBe(995);
  await node.restart();
  expect(await remaining(batch)).toBe(995);
  expect(await remaining({ ...batch, scheme: "nostr" })).toBe(990);
  expect(await remaining(payload(5))).toBe(985);

  const other = await verifiedUser();
  expect((await directory.evaluate(batch, other.attestation, other.key)).remaining).toBe(995);

  try {
    node.timeShift = HOUR;
    node.cleanUp();
    const answer = await send({ ...batch, attestation, auth: await authFor(batch, key) });
    expect((await answer.json()) as EvaluateResponse).toMatchObject({ remaining: 980 });
  } finally {
    node.timeShift = 0;
  }
});

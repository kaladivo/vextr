import { expect, test } from "bun:test";
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";
import { DAY, YEAR } from "@vextr/server-kit";
import {
  codeOf,
  forgeAttestation,
  newKey,
  outcomes,
  phoneBatch,
  refusal,
} from "@vextr/server-kit/testing";
import type { Signer } from "@vextr/service-client";
import { createDirectory, otherVerifierKey, verifierKey } from "./createDirectory";

/** A directory where each verifier may bring `limit` new numbers per day. */
function limitedTo(limit: number) {
  const node = createDirectory({ NEW_NUMBERS_PER_DAY: String(limit) });
  const newHash = () => bytesToHex(randomBytes(32));

  /** One lookup by somebody whose number has this hash. Each time with another key. */
  async function lookUp(hash: string, { by = verifierKey, domain = "verify.test" } = {}) {
    const key = newKey();
    // Clients sign with the real time, so the shift has to be added here.
    const signer: Signer = {
      pubkey: key.pubkey,
      signEvent: (event) => key.signEvent({ ...event, created_at: node.now() }),
    };
    const expiration = String(node.now() + 1000);
    const attestation = forgeAttestation(by, key.pubkey, { hash, domain, expiration });
    const client = await node.directoryClient();
    return client.evaluate(phoneBatch(1, "circle"), attestation, signer);
  }
  return { node, newHash, lookUp };
}

test("a verifier brings a limited number of new numbers per day, known ones are not held up", async () => {
  const { node, newHash, lookUp } = limitedTo(3);
  const known = [newHash(), newHash(), newHash()];
  for (const hash of known) expect((await lookUp(hash)).remaining).toBe(999);
  await lookUp(known[0] ?? "");

  const late = newHash();
  const error = await refusal(lookUp(late));
  expect([error.status, error.code]).toEqual([429, "verifier_daily_limit"]);
  expect(error.retryAfter).toBeGreaterThan(DAY - 60);
  expect(error.retryAfter).toBeLessThanOrEqual(DAY + DAY / 12);
  await node.restart();
  expect(await codeOf(lookUp(late))).toBe("verifier_daily_limit");
  expect(await outcomes(known.map((hash) => lookUp(hash)))).toEqual({ ok: 3 });

  node.timeShift = error.retryAfter ?? 0;
  expect((await lookUp(late)).remaining).toBe(999);
});

test("parallel requests cannot get past the limit", async () => {
  const { newHash, lookUp } = limitedTo(3);
  await lookUp(newHash());
  await lookUp(newHash());
  expect(await outcomes([lookUp(newHash()), lookUp(newHash())])).toEqual({
    ok: 1,
    verifier_daily_limit: 1,
  });
});

test("one number asking twice at the same moment takes one place", async () => {
  const { newHash, lookUp } = limitedTo(2);
  const hash = newHash();
  expect(await outcomes([lookUp(hash), lookUp(hash), lookUp(hash)])).toEqual({ ok: 3 });
  await lookUp(newHash());
  expect(await codeOf(lookUp(newHash()))).toBe("verifier_daily_limit");
});

test("each verifier has its own limit, and copied hashes of another one count as new", async () => {
  const { newHash, lookUp } = limitedTo(2);
  const other = { by: otherVerifierKey, domain: "other.test" };
  const hashes = [newHash(), newHash()];
  for (const hash of hashes) await lookUp(hash);
  expect(await codeOf(lookUp(newHash()))).toBe("verifier_daily_limit");

  // Its own quota as well, so one verifier cannot use up the lookups of another one's users.
  expect((await lookUp(hashes[0] ?? "", other)).remaining).toBe(999);
  await lookUp(newHash(), other);
  expect(await codeOf(lookUp(hashes[1] ?? "", other))).toBe("verifier_daily_limit");
  expect((await lookUp(hashes[1] ?? "")).remaining).toBe(998);
});

test("a lookup that is refused for its size takes no place", async () => {
  const node = createDirectory({ NEW_NUMBERS_PER_DAY: "1", LOOKUP_QUOTA: "10" });
  const client = await node.directoryClient();
  const ask = (count: number) => {
    const key = newKey();
    const attestation = forgeAttestation(verifierKey, key.pubkey, {});
    return client.evaluate(phoneBatch(count, "circle"), attestation, key);
  };
  expect(await codeOf(ask(11))).toBe("quota_exceeded");
  expect((await ask(10)).remaining).toBe(0);
  expect(await codeOf(ask(1))).toBe("verifier_daily_limit");
});

test("the operator sees how many new numbers each verifier brings, and nothing about people", async () => {
  const { node, newHash, lookUp } = limitedTo(2);
  const known = newHash();
  await lookUp(known);
  await lookUp(known);
  await lookUp(newHash());
  await outcomes([lookUp(newHash()), lookUp(newHash())]);
  expect(node.logs).toEqual(['{"alert":"verifier_daily_limit verify.test"}']);
  await node.restart();
  expect(node.logs.at(-1)).toContain('"new_number verify.test":2');
});

test("a number that keeps coming back stays known", async () => {
  const { node, newHash, lookUp } = limitedTo(1);
  const hash = newHash();
  for (const years of [0, 1.5, 3, 4.5]) {
    node.timeShift = years * YEAR;
    node.cleanUp();
    await lookUp(hash);
  }
  await lookUp(newHash());
  await lookUp(hash);
});

test("a number that stays away is forgotten after two years", async () => {
  const { node, newHash, lookUp } = limitedTo(1);
  const hash = newHash();
  await lookUp(hash);
  node.timeShift = 2 * YEAR - DAY;
  node.cleanUp();
  expect(node.query("SELECT * FROM known_numbers")).toHaveLength(1);
  node.timeShift = 2 * YEAR + DAY;
  node.cleanUp();
  expect(node.query("SELECT * FROM known_numbers")).toEqual([]);
  await lookUp(hash);
  expect(await codeOf(lookUp(newHash()))).toBe("verifier_daily_limit");
});

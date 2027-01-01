import { expect, test } from "bun:test";
import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { hexToBytes, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { createPacer } from "../src/wire/pacer";
import { createNobleRistretto, decodeElement } from "../src/wire/ristretto";
import { evaluateBatch, finalize, hashInput, isBatchProofValid } from "../src/wire/voprfBatch";

const { voprf, oprf } = ristretto255_oprf;
const pace = createPacer(5);
const ristretto = createNobleRistretto(pace);
const keys = voprf.deriveKeyPair(randomBytes(32), utf8ToBytes("test"));
const blindMany = (count: number) =>
  Array.from({ length: count }, (_, index) => {
    const input = utf8ToBytes(`tel:+42060000${index}`);
    return { input, ...voprf.blind(input) };
  });

test.each([1, 19, 20, 21, 100])("a batch of %i is byte for byte what noble computes", async (n) => {
  const blinded = blindMany(n).map((item) => item.blinded);
  const seed = randomBytes(48);
  const ours = await evaluateBatch(keys, blinded.map(decodeElement), pace, () => seed);
  const noble = voprf.blindEvaluateBatch(keys.secretKey, keys.publicKey, blinded, () => seed);
  expect(ours.evaluated).toEqual(noble.evaluated);
  expect(ours.proof).toEqual(noble.proof);
});

test("RFC 9497 A.1.2 test vectors", async () => {
  const secretKey = hexToBytes("e6f73f344b79b379f1a0dd37e07ff62e38d9f71345ce62ae3a9bc60b04ccd909");
  const publicKey = hexToBytes("c803e2cc6b05fc15064549b5920659ca4a77b2cca6f04f6b357009335476ad4e");
  const inputs = ["00", "5a".repeat(17)].map(hexToBytes);
  const derived = voprf.deriveKeyPair(hexToBytes("a3".repeat(32)), utf8ToBytes("test key"));
  expect(derived.secretKey).toEqual(secretKey);
  expect(derived.publicKey).toEqual(publicKey);
  const expected = [
    "b58cfbe118e0cb94d79b5fd6a6dafb98764dff49c14e1770b566e42402da1a7da4d8527693914139caee5bd03903af43a491351d23b430948dd50cde10d32b3c",
    "8a9a2f3c7f085b65933594309041fc1898d42d0858e59f90814ae90571a6df60356f4610bf816f27afdd84f47719e480906d27ecd994985890e5f539e7ea74b6",
  ].map(hexToBytes);
  const outputs = await Promise.all(
    inputs.map(async (input) => {
      const { blind, blinded } = voprf.blind(input);
      const { evaluated } = await evaluateBatch(derived, [decodeElement(blinded)], pace);
      return oprf.finalize(input, blind, evaluated[0] ?? new Uint8Array());
    }),
  );
  expect(outputs).toEqual(expected);
});

test("noble accepts our proof, and both unblinding paths agree", async () => {
  const items = blindMany(30);
  const { evaluated, proof } = await evaluateBatch(
    keys,
    items.map((item) => decodeElement(item.blinded)),
    pace,
  );
  const full = items.map((item, i) => ({ ...item, evaluated: evaluated[i] ?? new Uint8Array() }));
  expect(full.map((item) => oprf.finalize(item.input, item.blind, item.evaluated))).toEqual(
    voprf.finalizeBatch(full, keys.publicKey, proof),
  );
});

test("a proof only holds for its own key and elements", async () => {
  const blinded = blindMany(25).map((item) => item.blinded);
  const { evaluated, proof } = await evaluateBatch(keys, blinded.map(decodeElement), pace);
  const other = voprf.generateKeyPair().publicKey;
  const swapped = [...evaluated.slice(1), ...evaluated.slice(0, 1)];
  const isValid = (publicKey: Uint8Array, answer: Uint8Array[]) =>
    isBatchProofValid(ristretto, publicKey, blinded, answer, proof, pace);
  expect(await isValid(keys.publicKey, evaluated)).toBe(true);
  expect(await isValid(other, evaluated)).toBe(false);
  expect(await isValid(keys.publicKey, swapped)).toBe(false);
  expect(await isValid(keys.publicKey, evaluated.slice(1))).toBe(false);
});

test("noble finalizes our blinding to the same outputs", async () => {
  const inputs = blindMany(3).map(({ input }) => input);
  const blindings = await ristretto.blind(inputs.map(hashInput));
  const items = blindings.map(({ blind, blinded }, i) => {
    const { evaluated, proof } = voprf.blindEvaluate(keys.secretKey, keys.publicKey, blinded);
    return { input: inputs[i] ?? new Uint8Array(), blind, blinded, evaluated, proof };
  });
  const elements = await ristretto.unblind(
    items.map(({ evaluated }) => evaluated),
    items.map(({ blind }) => blind),
  );
  expect(items.map(({ input }, i) => finalize(input, elements[i] ?? new Uint8Array()))).toEqual(
    items.map(({ input, blind, evaluated, blinded, proof }) =>
      voprf.finalize(input, blind, evaluated, blinded, keys.publicKey, proof),
    ),
  );
});

test("the identity and malformed elements are refused", () => {
  expect(() => decodeElement(new Uint8Array(32))).toThrow();
  expect(() => decodeElement(new Uint8Array(32).fill(255))).toThrow();
});

test("a batch offers a pause after every element, and the pacer takes it when time is up", async () => {
  const blinded = blindMany(100).map((item) => decodeElement(item.blinded));
  let offers = 0;
  await evaluateBatch(keys, blinded, async () => void offers++);
  expect(offers).toBeGreaterThanOrEqual(200);

  let turns = 0;
  const timer = setInterval(() => turns++, 0);
  await evaluateBatch(keys, blinded, createPacer(1));
  clearInterval(timer);
  expect(turns).toBeGreaterThan(5);
});

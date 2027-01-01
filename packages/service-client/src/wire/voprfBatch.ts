/**
 * RFC 9497 VOPRF batches that can pause. @noble/curves computes a batch in one synchronous call,
 * which would stall a server on one core and freeze an app on Hermes. The tests check that all
 * functions agree with @noble/curves byte for byte.
 */
import { expand_message_xmd } from "@noble/curves/abstract/hash-to-curve.js";
import { ristretto255, ristretto255_hasher } from "@noble/curves/ed25519.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { concatBytes, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import type { Pace } from "./pacer";
import { OPRF_SUITE } from "./protocol";
import { inPairs, randomScalar, weightedSum, type Element, type Ristretto } from "./ristretto";

const { Point } = ristretto255;
const { Fn } = Point;

const CONTEXT = concatBytes(
  utf8ToBytes("OPRFV1-"),
  Uint8Array.of(0x01),
  utf8ToBytes(`-${OPRF_SUITE}`),
);
const SEED_DST = concatBytes(utf8ToBytes("Seed-"), CONTEXT);
const SCALAR_DST = concatBytes(utf8ToBytes("HashToScalar-"), CONTEXT);
const GROUP_DST = concatBytes(utf8ToBytes("HashToGroup-"), CONTEXT);

const uint16 = (value: number): Uint8Array => Uint8Array.of(value >> 8, value & 0xff);
const withLength = (bytes: Uint8Array): Uint8Array => concatBytes(uint16(bytes.length), bytes);
const hashToScalar = (message: Uint8Array): bigint =>
  ristretto255_hasher.hashToScalar(message, { DST: SCALAR_DST });

/** The 64 bytes from which `Ristretto.blind` derives the element of an input. */
export const hashInput = (input: Uint8Array): Uint8Array =>
  expand_message_xmd(input, GROUP_DST, 64, sha512);

/** The output for an input and its unblinded element. */
export const finalize = (input: Uint8Array, element: Uint8Array): Uint8Array =>
  sha512(concatBytes(withLength(input), withLength(element), utf8ToBytes("Finalize")));

export interface EvaluatedBatch {
  evaluated: Uint8Array[];
  proof: Uint8Array;
}

export async function evaluateBatch(
  keys: { secretKey: Uint8Array; publicKey: Uint8Array },
  elements: Element[],
  pace: Pace,
  random: (length: number) => Uint8Array = randomBytes,
): Promise<EvaluatedBatch> {
  const secret = Fn.fromBytes(keys.secretKey);
  const blinded: Uint8Array[] = [];
  const evaluated: Uint8Array[] = [];
  for (const element of elements) {
    blinded.push(element.toBytes());
    evaluated.push(element.multiply(secret).toBytes());
    await pace();
  }

  const weights = await compositeWeights(keys.publicKey, blinded, evaluated, pace);
  const m = await weightedSum(elements, weights, pace);
  const nonce = randomScalar(random);
  const points = [m, m.multiply(secret), Point.BASE.multiply(nonce), m.multiply(nonce)];
  const challenge = proofChallenge(
    keys.publicKey,
    points.map((point) => point.toBytes()),
  );
  const response = Fn.sub(nonce, Fn.mul(challenge, secret));
  return { evaluated, proof: concatBytes(Fn.toBytes(challenge), Fn.toBytes(response)) };
}

/**
 * False when the elements were not all evaluated with the key behind `publicKey`. Throws when one of them, the key or
 * the proof is malformed.
 */
export async function isBatchProofValid(
  ristretto: Ristretto,
  publicKey: Uint8Array,
  blinded: Uint8Array[],
  evaluated: Uint8Array[],
  proof: Uint8Array,
  pace: Pace,
): Promise<boolean> {
  if (blinded.length !== evaluated.length || proof.length !== 2 * Fn.BYTES) return false;
  const challenge = Fn.fromBytes(proof.subarray(0, Fn.BYTES));
  const response = Fn.fromBytes(proof.subarray(Fn.BYTES));
  const proofScalars = [response, challenge].map((scalar) => Fn.toBytes(scalar));

  const weights = (await compositeWeights(publicKey, blinded, evaluated, pace)).map((weight) =>
    Fn.toBytes(weight),
  );
  const m = await ristretto.weightedSum(blinded, weights);
  const z = await ristretto.weightedSum(evaluated, weights);
  const t2 = await ristretto.weightedSum([Point.BASE.toBytes(), publicKey], proofScalars);
  const t3 = await ristretto.weightedSum([m, z], proofScalars);
  return Fn.eql(challenge, proofChallenge(publicKey, [m, z, t2, t3]));
}

async function compositeWeights(
  publicKey: Uint8Array,
  blinded: Uint8Array[],
  evaluated: Uint8Array[],
  pace: Pace,
): Promise<bigint[]> {
  const seed = withLength(sha512(concatBytes(withLength(publicKey), withLength(SEED_DST))));
  const weights: bigint[] = [];
  for (const [element, counterpart] of inPairs(blinded, evaluated)) {
    const transcript = concatBytes(
      seed,
      uint16(weights.length),
      withLength(element),
      withLength(counterpart),
      utf8ToBytes("Composite"),
    );
    weights.push(hashToScalar(transcript));
    await pace();
  }
  return weights;
}

const proofChallenge = (publicKey: Uint8Array, elements: Uint8Array[]): bigint =>
  hashToScalar(
    concatBytes(
      withLength(publicKey),
      ...elements.map((element) => withLength(element)),
      utf8ToBytes("Challenge"),
    ),
  );

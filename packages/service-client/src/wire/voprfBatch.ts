/**
 * RFC 9497 VOPRF batches that can pause. @noble/curves computes a batch in one synchronous call,
 * which would stall a server on one core and freeze an app on Hermes. The tests check that both
 * functions agree with @noble/curves byte for byte.
 */
import { mulAddUnsafe } from "@noble/curves/abstract/curve.js";
import { mapHashToField } from "@noble/curves/abstract/modular.js";
import { ristretto255, ristretto255_hasher } from "@noble/curves/ed25519.js";
import { sha512 } from "@noble/hashes/sha2.js";
import { concatBytes, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import type { Pace } from "./pacer";
import { OPRF_SUITE } from "./protocol";

const { Point } = ristretto255;
const { Fn } = Point;
export type Element = typeof Point.BASE;

const MSM_CHUNK = 20;
const SCALAR_SEED_BYTES = 48;
const CONTEXT = concatBytes(
  utf8ToBytes("OPRFV1-"),
  Uint8Array.of(0x01),
  utf8ToBytes(`-${OPRF_SUITE}`),
);
const SEED_DST = concatBytes(utf8ToBytes("Seed-"), CONTEXT);
const SCALAR_DST = concatBytes(utf8ToBytes("HashToScalar-"), CONTEXT);

const uint16 = (value: number): Uint8Array => Uint8Array.of(value >> 8, value & 0xff);
const withLength = (bytes: Uint8Array): Uint8Array => concatBytes(uint16(bytes.length), bytes);
const hashToScalar = (message: Uint8Array): bigint =>
  ristretto255_hasher.hashToScalar(message, { DST: SCALAR_DST });

/** Throws on malformed encodings and on the identity, which RFC 9497 forbids on the wire. */
export function decodeElement(bytes: Uint8Array): Element {
  const point = Point.fromBytes(bytes);
  if (point.equals(Point.ZERO)) throw new Error("identity element");
  return point;
}

export interface EvaluatedBatch {
  evaluated: Uint8Array[];
  proof: Uint8Array;
}

export async function evaluateBatch(
  keys: { secretKey: Uint8Array; publicKey: Uint8Array },
  blinded: Element[],
  pace: Pace,
  random: (length: number) => Uint8Array = randomBytes,
): Promise<EvaluatedBatch> {
  const secret = Fn.fromBytes(keys.secretKey);
  const evaluated: Element[] = [];
  for (const element of blinded) {
    evaluated.push(element.multiply(secret));
    await pace();
  }

  const weights = await compositeWeights(keys.publicKey, blinded, evaluated, pace);
  const m = await weightedSum(blinded, weights, pace);
  const z = m.multiply(secret);
  const nonce = Fn.fromBytes(mapHashToField(random(SCALAR_SEED_BYTES), Fn.ORDER, true));
  const challenge = proofChallenge(
    keys.publicKey,
    m,
    z,
    Point.BASE.multiply(nonce),
    m.multiply(nonce),
  );
  const response = Fn.sub(nonce, Fn.mul(challenge, secret));
  return {
    evaluated: evaluated.map((element) => element.toBytes()),
    proof: concatBytes(Fn.toBytes(challenge), Fn.toBytes(response)),
  };
}

/** False when the elements were not all evaluated with the key behind `publicKey`. */
export async function isBatchProofValid(
  publicKey: Uint8Array,
  blinded: Element[],
  evaluated: Element[],
  proof: Uint8Array,
  pace: Pace,
): Promise<boolean> {
  if (blinded.length !== evaluated.length || proof.length !== 2 * Fn.BYTES) return false;
  const key = decodeElement(publicKey);
  const challenge = Fn.fromBytes(proof.subarray(0, Fn.BYTES));
  const response = Fn.fromBytes(proof.subarray(Fn.BYTES));

  const weights = await compositeWeights(publicKey, blinded, evaluated, pace);
  const m = await weightedSum(blinded, weights, pace);
  const z = await weightedSum(evaluated, weights, pace);
  const t2 = mulAddUnsafe(Point, [Point.BASE, key], [response, challenge]);
  const t3 = mulAddUnsafe(Point, [m, z], [response, challenge]);
  return Fn.eql(challenge, proofChallenge(publicKey, m, z, t2, t3));
}

async function compositeWeights(
  publicKey: Uint8Array,
  blinded: Element[],
  evaluated: Element[],
  pace: Pace,
): Promise<bigint[]> {
  const seed = withLength(sha512(concatBytes(withLength(publicKey), withLength(SEED_DST))));
  const weights: bigint[] = [];
  for (const [index, element] of blinded.entries()) {
    const counterpart = evaluated[index];
    if (!counterpart) throw new Error("batch size mismatch");
    weights.push(
      hashToScalar(
        concatBytes(
          seed,
          uint16(index),
          withLength(element.toBytes()),
          withLength(counterpart.toBytes()),
          utf8ToBytes("Composite"),
        ),
      ),
    );
    await pace();
  }
  return weights;
}

async function weightedSum(points: Element[], weights: bigint[], pace: Pace): Promise<Element> {
  let sum: Element = Point.ZERO;
  for (let start = 0; start < points.length; start += MSM_CHUNK) {
    const end = start + MSM_CHUNK;
    sum = sum.add(mulAddUnsafe(Point, points.slice(start, end), weights.slice(start, end)));
    await pace();
  }
  return sum;
}

const proofChallenge = (publicKey: Uint8Array, ...points: Element[]): bigint =>
  hashToScalar(
    concatBytes(
      withLength(publicKey),
      ...points.map((point) => withLength(point.toBytes())),
      utf8ToBytes("Challenge"),
    ),
  );

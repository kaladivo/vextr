import { mulAddUnsafe } from "@noble/curves/abstract/curve.js";
import { invertCt, mapHashToField } from "@noble/curves/abstract/modular.js";
import { ristretto255, ristretto255_hasher } from "@noble/curves/ed25519.js";
import { randomBytes } from "@noble/hashes/utils.js";
import type { Pace } from "./pacer";

/**
 * The slow part of a lookup, for a whole batch at once. Elements and scalars are 32 bytes. Rejects when an element is
 * malformed or the identity, which RFC 9497 forbids on the wire.
 */
export interface Ristretto {
  /** Turns each hash of 64 bytes into an element and multiplies it by a new random scalar. */
  blind(hashes: Uint8Array[]): Promise<Blinding[]>;
  /** Multiplies each element by the inverse of its blind. */
  unblind(elements: Uint8Array[], blinds: Uint8Array[]): Promise<Uint8Array[]>;
  /** The sum of each element times its weight. Only for public values. */
  weightedSum(elements: Uint8Array[], weights: Uint8Array[]): Promise<Uint8Array>;
}

export interface Blinding {
  /** Secret. */
  blind: Uint8Array;
  blinded: Uint8Array;
}

const { Point } = ristretto255;
const { Fn } = Point;
export type Element = typeof Point.BASE;

const MSM_CHUNK = 20;
const SCALAR_SEED_BYTES = 48;

/** With @noble/curves, on this thread. */
export const createNobleRistretto = (pace: Pace): Ristretto => ({
  async blind(hashes) {
    const blindings: Blinding[] = [];
    for (const hash of hashes) {
      const blind = randomScalar();
      const blinded = nonIdentity(ristretto255_hasher.deriveToCurve!(hash)).multiply(blind);
      blindings.push({ blind: Fn.toBytes(blind), blinded: blinded.toBytes() });
      await pace();
    }
    return blindings;
  },

  async unblind(elements, blinds) {
    const unblinded: Uint8Array[] = [];
    for (const [element, blind] of inPairs(elements, blinds)) {
      const inverse = invertCt(Fn.fromBytes(blind), Fn.ORDER);
      unblinded.push(decodeElement(element).multiply(inverse).toBytes());
      await pace();
    }
    return unblinded;
  },

  async weightedSum(elements, weights) {
    const points: Element[] = [];
    for (const element of elements) {
      points.push(decodeElement(element));
      await pace();
    }
    const scalars = weights.map((weight) => Fn.fromBytes(weight));
    return (await weightedSum(points, scalars, pace)).toBytes();
  },
});

/** Throws on malformed encodings and on the identity. */
export const decodeElement = (bytes: Uint8Array): Element => nonIdentity(Point.fromBytes(bytes));

function nonIdentity(point: Element): Element {
  if (point.equals(Point.ZERO)) throw new Error("identity element");
  return point;
}

/** Never zero. */
export const randomScalar = (random: (length: number) => Uint8Array = randomBytes): bigint =>
  Fn.fromBytes(mapHashToField(random(SCALAR_SEED_BYTES), Fn.ORDER, true));

export async function weightedSum(
  points: Element[],
  weights: bigint[],
  pace: Pace,
): Promise<Element> {
  if (points.length !== weights.length) throw new Error("batch size mismatch");
  let sum: Element = Point.ZERO;
  for (let start = 0; start < points.length; start += MSM_CHUNK) {
    const end = start + MSM_CHUNK;
    sum = sum.add(mulAddUnsafe(Point, points.slice(start, end), weights.slice(start, end)));
    await pace();
  }
  return sum;
}

export function inPairs<First, Second>(first: First[], second: Second[]): [First, Second][] {
  if (first.length !== second.length) throw new Error("batch size mismatch");
  return first.map((item, index) => [item, second[index] as Second]);
}

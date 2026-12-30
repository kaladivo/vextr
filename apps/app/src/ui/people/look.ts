import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { coats, hairColours, papers, tops } from "./wardrobe";

/** What a hidden person wears. The numbers are places in the lists of the wardrobe. */
export type Look = {
  readonly papers: number;
  readonly top: number;
  readonly coat: number;
  readonly cut: Cut;
  readonly hair: number;
  /** In steps of 4 degrees. */
  readonly tilt: -1 | 0 | 1;
  /** "you" is the orange hat, which no key can produce. */
  readonly hat: number | "you";
};

export const cuts = ["plain", "stripes", "buttons", "pocket"] as const;
export type Cut = (typeof cuts)[number];

const tilts = [-1, 0, 1] as const;

const pick = <T>(items: readonly T[], byte: number): T => items[byte % items.length] as T;

const indexIn = (items: readonly unknown[], byte: number) => byte % items.length;

/**
 * What the picture of a hidden person is made from: 7 bytes as hex. The key is the public key of one offer or one
 * request in lowercase hex, never the key of a person. Both sides must get the same bytes from it.
 */
export const seedOf = (key: string): string => bytesToHex(sha256(utf8ToBytes(key)).subarray(0, 7));

/** The person for a seed. What each byte means is fixed, or a person would change with an update of the app. */
export const lookOf = (seed: string): Look => {
  const byte = (index: number) => Number.parseInt(seed.slice(index * 2, index * 2 + 2), 16) || 0;
  return {
    papers: indexIn(papers, byte(0)),
    top: indexIn(tops, byte(1)),
    coat: indexIn(coats, byte(2)),
    cut: pick(cuts, byte(3)),
    hair: indexIn(hairColours, byte(4)),
    tilt: pick(tilts, byte(5)),
    hat: indexIn(papers, byte(6)),
  };
};

export const you: Look = {
  papers: 0,
  top: 0,
  coat: 0,
  cut: "buttons",
  hair: 1,
  tilt: 0,
  hat: "you",
};

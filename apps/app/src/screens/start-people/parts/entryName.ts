import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

/** The user name in a password manager. It is another one for every account, so that none replaces another. */
export const entryName = (words: readonly string[]) =>
  `Vextr ${bytesToHex(sha256(utf8ToBytes(words.join(" "))).subarray(0, 2)).toUpperCase()}`;

import { bytesToHex, hexToBytes } from "@vextr/core";

/** A set of small numbers as one bit each, in hex. 500 of them take 125 characters. */
export function writeMarks(numbers: readonly number[]): string {
  const bytes = new Uint8Array(numbers.reduce((size, number) => Math.max(size, (number >> 3) + 1), 0));
  for (const number of numbers) bytes[number >> 3] = (bytes[number >> 3] ?? 0) | (1 << (number & 7));
  return bytesToHex(bytes);
}

export function readMarks(marks: string): number[] {
  return [...hexToBytes(marks)].flatMap((byte, i) => [0, 1, 2, 3, 4, 5, 6, 7].flatMap((bit) => (byte & (1 << bit) ? [i * 8 + bit] : [])));
}

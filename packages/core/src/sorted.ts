/** Hermes in React Native 0.88 has no `Array.prototype.toSorted`. */
export function sorted<T>(items: Iterable<T>, compare: (a: T, b: T) => number): T[] {
  // oxlint-disable-next-line unicorn/no-array-sort
  return [...items].sort(compare);
}

/** Plain code unit order, the same on every device. */
export function byText(a: string, b: string): number {
  return a < b ? -1 : Number(a > b);
}

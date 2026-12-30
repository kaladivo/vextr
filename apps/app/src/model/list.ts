/** Hermes in React Native 0.88 has no `Array.prototype.toSorted`. */
export function sorted<T>(items: Iterable<T>, compare: (a: T, b: T) => number): T[] {
  // oxlint-disable-next-line unicorn/no-array-sort
  return [...items].sort(compare);
}

/** The same for `toReversed`. */
export function reversed<T>(items: Iterable<T>): T[] {
  // oxlint-disable-next-line unicorn/no-array-reverse
  return [...items].reverse();
}

/** The languages of the app sort their letters almost alike, so one order serves all of them. */
export function byName(a: { readonly name: string }, b: { readonly name: string }): number {
  return a.name.localeCompare(b.name, "cs");
}

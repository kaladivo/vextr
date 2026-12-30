/** Forgets the oldest entries when full. */
export type BoundedSet = { has(value: string): boolean; add(value: string): void };

export function createBoundedSet(capacity: number): BoundedSet {
  const values = new Set<string>();
  return {
    has: (value) => values.has(value),
    add(value) {
      values.add(value);
      const [oldest] = values;
      if (values.size > capacity && oldest !== undefined) values.delete(oldest);
    },
  };
}

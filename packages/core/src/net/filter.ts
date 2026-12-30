import type { NostrEvent } from "../event";
import { sorted } from "../sorted";

/** Every list is required to match. An empty list matches nothing. */
export type Filter = {
  readonly ids?: readonly string[];
  readonly authors?: readonly string[];
  readonly kinds?: readonly number[];
  readonly [tag: `#${string}`]: readonly string[] | undefined;
  readonly since?: number;
  readonly until?: number;
  readonly limit?: number;
};

type ListName = "ids" | "authors" | `#${string}`;

function isListName(name: string): name is ListName {
  return name === "ids" || name === "authors" || name.startsWith("#");
}

function lists(filter: Filter): [ListName, readonly string[]][] {
  return Object.keys(filter)
    .filter(isListName)
    .flatMap((name): [ListName, readonly string[]][] => {
      const values = filter[name];
      return values === undefined ? [] : [[name, values]];
    });
}

export function countValues(filter: Filter): number {
  return lists(filter).reduce((sum, [, values]) => sum + values.length, 0);
}

/** Splits the longest list until no filter carries more than `maxValues` keys. */
export function splitFilter(filter: Filter, maxValues: number): Filter[] {
  const longestFirst = sorted(lists(filter), ([, a], [, b]) => b.length - a.length);
  if (filter.kinds?.length === 0 || longestFirst.some(([, values]) => values.length === 0)) return [];
  const [longest] = longestFirst;
  const total = countValues(filter);
  if (longest === undefined || total <= maxValues || longest[1].length === 1) return [filter];
  const [name, values] = longest;
  const size = Math.max(1, maxValues - (total - values.length));
  const chunks: Filter[] = [];
  for (let start = 0; start < values.length; start += size) {
    chunks.push(...splitFilter({ ...filter, [name]: values.slice(start, start + size) }, maxValues));
  }
  return chunks;
}

export function matchesFilter(filter: Filter, event: NostrEvent): boolean {
  if (filter.kinds && !filter.kinds.includes(event.kind)) return false;
  if (filter.since !== undefined && event.created_at < filter.since) return false;
  if (filter.until !== undefined && event.created_at > filter.until) return false;
  return lists(filter).every(([name, values]) => {
    if (name === "ids") return values.includes(event.id);
    if (name === "authors") return values.includes(event.pubkey);
    return event.tags.some(([key, value]) => key === name.slice(1) && value !== undefined && values.includes(value));
  });
}

import type { NostrEvent } from "../event";
import type { Filter } from "./filter";
import type { RelayLimits } from "./info";

const PAGE = 100;

export function pageSize(limits: RelayLimits): number {
  return Math.min(PAGE, limits.maxLimit ?? PAGE);
}

/** One answered REQ: what came in before EOSE. */
export type Page = { readonly filter: Filter; count: number; oldest: number };

export function startPage(filter: Filter): Page {
  return { filter, count: 0, oldest: Number.POSITIVE_INFINITY };
}

export function addToPage(page: Page, event: NostrEvent): void {
  page.count += 1;
  page.oldest = Math.min(page.oldest, event.created_at);
}

/** The whole page is from one second, which may have more events. They cannot be asked for. */
export const isCrowded = ({ filter, count, oldest }: Page) => count >= (filter.limit ?? PAGE) && oldest === filter.until;

/**
 * The next older page, or null when the relay has nothing more. `until` is inclusive, so events that share the
 * oldest second are asked for once more before the cursor steps below it.
 */
export function nextPage(page: Page, hints: readonly string[], limits: RelayLimits): Filter | null {
  const { filter, count, oldest } = page;
  if (hints.includes("finish") || count === 0) return null;
  const full = count >= (filter.limit ?? PAGE);
  if (limits.maxLimit !== undefined && !full && !hints.includes("more")) return null;
  const until = filter.until === undefined || oldest < filter.until ? oldest : filter.until - 1;
  return until < (filter.since ?? 0) ? null : { ...filter, until };
}

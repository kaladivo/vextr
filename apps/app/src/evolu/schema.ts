import { id, nullOr, String as EvoluString } from "@evolu/common";
import { COLUMNS } from "@/engine/storage/tables";

/**
 * Evolu creates tables and columns from this and does not look at values, so every column has the same type here. The
 * real types are in `tables.ts`. Tables and columns may be added after a release, never renamed or removed.
 */
const column = nullOr(EvoluString);
type AnyTable = { readonly id: ReturnType<typeof id<"Row">> } & Readonly<Record<string, typeof column>>;

export const schema = Object.fromEntries(
  Object.entries(COLUMNS).map(([table, columns]) => [
    table,
    { id: id("Row"), ...Object.fromEntries(Object.keys(columns).map((name) => [name, column])) },
  ]),
) as unknown as { readonly [table: string]: AnyTable };

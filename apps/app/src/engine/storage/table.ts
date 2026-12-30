import { signal } from "@preact/signals-core";
import { decode, encode, type Columns, type NewRow, type RawRow, type Row } from "./columns";
import type { Database } from "./database";

/**
 * One table in memory. Reads inside a `computed` run again when the table changes, and a row keeps its object until it
 * changes. Writes are visible at once and saved in the background.
 */
export type Table<C extends Columns> = {
  rows(): ReadonlyMap<string, Row<C>>;
  get(id: string): Row<C> | undefined;
  /** Adds a row, or changes all given columns of the one that is there. */
  put(id: string, values: NewRow<C>): void;
  /** Does nothing when the row is not there. */
  change(id: string, values: Partial<Omit<Row<C>, "id">>): void;
  remove(id: string): void;
  /** From the database. */
  receive(rows: readonly RawRow[]): void;
  clear(): void;
};

export function createTable<C extends Columns>(name: string, columns: C, database: () => Database): Table<C> {
  const rows = new Map<string, Row<C>>();
  // The map changes in place, so that thousands of rows can arrive one by one.
  const version = signal(0);
  const changed = () => {
    version.value = version.peek() + 1;
  };
  const empty = Object.fromEntries(Object.keys(columns).map((column) => [column, null]));

  function write(id: string, values: Readonly<Record<string, unknown>>) {
    rows.set(id, { id, ...empty, ...rows.get(id), ...values } as Row<C>);
    database().write(name, id, encode(columns, values));
    changed();
  }

  return {
    rows() {
      void version.value;
      return rows;
    },
    get(id) {
      void version.value;
      return rows.get(id);
    },
    put: write,
    change(id, values) {
      if (rows.has(id)) write(id, values);
    },
    remove(id) {
      if (!rows.delete(id)) return;
      database().remove(name, id);
      changed();
    },
    receive(received) {
      const before = rows.size;
      let hasChanged = false;
      for (const raw of received) {
        const row = raw.isDeleted === 1 ? null : decode(columns, raw);
        if (!row) rows.delete(raw.id);
        else if (JSON.stringify(row) !== JSON.stringify(rows.get(raw.id))) {
          rows.set(raw.id, row);
          hasChanged = true;
        }
      }
      if (hasChanged || rows.size !== before) changed();
    },
    clear() {
      rows.clear();
      changed();
    },
  };
}

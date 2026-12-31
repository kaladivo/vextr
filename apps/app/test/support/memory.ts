import { signal } from "@preact/signals-core";
import type { RawRow, RawValue } from "@/engine/storage/columns";
import type { Database, SyncRelay } from "@/engine/storage/database";

type Stored = Map<string, Map<string, RawRow>>;

/** What the devices of one account share, for tests. Local tables start with "_", as in Evolu. */
export function createMemoryCloud() {
  const shared: Stored = new Map();
  let writes = 0;
  const devices = new Set<(table: string, rows: readonly RawRow[]) => void>();
  return {
    shared,
    /** How often all devices wrote something. */
    writes: () => writes,
    /** `local` survives closing the database, so a test can start the app again. */
    open(local: Stored = new Map()): Database {
      const listeners = new Set<(table: string, rows: readonly RawRow[]) => void>();
      const tableOf = (name: string) => {
        const stored = name.startsWith("_") ? local : shared;
        const table = stored.get(name) ?? new Map<string, RawRow>();
        stored.set(name, table);
        return table;
      };
      const receive = (table: string, rows: readonly RawRow[]) => {
        for (const listener of listeners) listener(table, rows);
      };
      devices.add(receive);
      const syncRelays = signal<readonly SyncRelay[]>([]);

      function write(name: string, id: string, values: Readonly<Record<string, RawValue>>) {
        writes++;
        const row = { ...tableOf(name).get(id), ...values, id };
        tableOf(name).set(id, row);
        if (!name.startsWith("_")) for (const device of devices) if (device !== receive) device(name, [row]);
      }

      return {
        load: async (name) => [...tableOf(name).values()].filter(({ isDeleted }) => isDeleted !== 1),
        write,
        remove(name, id) {
          if (name.startsWith("_")) tableOf(name).delete(id);
          else write(name, id, { isDeleted: 1 });
        },
        saved: async () => true,
        onChanges: (listener) => void listeners.add(listener),
        catchUp: async () => {},
        useSyncRelays(addresses) {
          syncRelays.value = addresses.map((address) => ({ address, state: "synced" }));
        },
        syncAgain() {},
        syncRelays,
        health: signal("fine" as const),
        destroy: async () => {
          devices.delete(receive);
          local.clear();
        },
        close: async () => void devices.delete(receive),
      };
    },
  };
}
export type MemoryCloud = ReturnType<typeof createMemoryCloud>;

/** What a device had when it was switched off. */
export function copyOf({ shared }: MemoryCloud): MemoryCloud {
  const copy = createMemoryCloud();
  for (const [name, rows] of shared) copy.shared.set(name, new Map([...rows].map(([id, row]) => [id, { ...row }])));
  return copy;
}

/** Both get the rows that only the other one has, and `newer` wins for the others. */
export function sync(newer: MemoryCloud, older: MemoryCloud): void {
  const [toNewer, toOlder] = [newer.open(), older.open()];
  for (const [name, rows] of older.shared) for (const [id, row] of rows) if (!newer.shared.get(name)?.has(id)) toNewer.write(name, id, row);
  for (const [name, rows] of newer.shared) for (const [id, row] of rows) toOlder.write(name, id, row);
}

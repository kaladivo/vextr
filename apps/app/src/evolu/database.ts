import { signal } from "@preact/signals-core";
import {
  AppName,
  createAppOwner,
  createEvolu,
  createQueryBuilder,
  idBytesToId,
  kyselySql,
  OwnerSecret,
  WebSocketUrlFromString,
  type EvoluDeps,
  type IdBytes,
  type Run,
} from "@evolu/common";
import { relaySyncStateToStatus, syncStateToRelaySyncStates, type EvoluError } from "@evolu/common/local-first";
import type { RawRow, RawValue } from "@/engine/storage/columns";
import type { Database, StorageHealth, SyncRelay } from "@/engine/storage/database";
import { schema } from "./schema";

type Write = { readonly kind: "upsert" | "update"; readonly table: string; readonly values: Readonly<Record<string, RawValue>> };

/** The mutations of Evolu with the table chosen at runtime. */
type Mutate = (
  table: string,
  values: Readonly<Record<string, RawValue>>,
  options: { readonly onSuccess: () => void; readonly onError: () => void },
) => void;

/** A full disk is tried again this often. */
const RETRY_WRITES = 10_000;

const createQuery = createQueryBuilder(schema);
const isLocal = (table: string) => table.startsWith("_");

const allRows = (table: string) => createQuery((db) => db.selectFrom(table).selectAll());
const someRows = (table: string, ids: readonly string[]) =>
  createQuery((db) => db.selectFrom(table).selectAll().where("id", "in", ids as never));

type HistoryRow = { readonly position: number; readonly table: string; readonly row: IdBytes };
const headQuery = createQuery((db) =>
  db.selectFrom("evolu_history").select(kyselySql<number>`rowid`.as("position")).orderBy("position", "desc").limit(1),
);
const changesAfter = (position: number) =>
  createQuery((db) =>
    db
      .selectFrom("evolu_history")
      .select([kyselySql<number>`max(rowid)`.as("position"), "table", "id as row"])
      .where(kyselySql<boolean>`rowid > ${kyselySql.lit(position)}`)
      .groupBy(["table", "id"]),
  );
/** SQLite takes a limited number of values in one query. */
const MAX_IDS = 500;

/** Opens the database of one account. `secret` are the 32 bytes that everything of it is encrypted with. */
export async function openEvolu(
  run: Run<EvoluDeps>,
  secret: Uint8Array,
  { appName = "vextr", memoryOnly = false }: { readonly appName?: string; readonly memoryOnly?: boolean } = {},
): Promise<Database> {
  const appOwner = createAppOwner(OwnerSecret.orThrow(secret));
  const { evoluError, syncState } = run.deps;
  const refused = refusal(evoluError);
  const evolu = await run.ok(
    createEvolu(schema, {
      appName: AppName.orThrow(appName),
      appOwner,
      memoryOnly,
      transports: [],
      onDatabaseDeleted: () => {},
    }),
  );
  await Promise.race([evolu.loadQuery(headQuery), refused]);

  const listeners = new Set<(table: string, rows: readonly RawRow[]) => void>();
  const health = signal<StorageHealth>((await evolu.devicePersistence) === "NotPersisted" ? "temporary" : "fine");
  const syncRelays = signal<readonly SyncRelay[]>([]);
  /** Rows with a deletion on record, which a new value alone does not take back. */
  const deleted = new Set<string>();
  /** By row. Each write of a row carries all of it that is not on the disk yet. */
  const unsaved = new Map<string, Write>();
  const waiting: ((isSaved: boolean) => void)[] = [];
  let running = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let writes = 0;
  let position = (await evolu.loadQuery(headQuery, { cache: false }))[0]?.position ?? 0;
  let reading: Promise<void> | null = null;
  let isOver = false;
  let readAgain = false;
  let stopSync: (() => void) | undefined;
  /** When each sync relay was last sent something before the last question, by transport. */
  let sentBefore: ReadonlyMap<string, number | null> = new Map();

  function mutate(kind: Write["kind"], table: string, id: string, values: Write["values"]) {
    const row = `${table} ${id}`;
    const before = unsaved.get(row);
    const write = { kind: before?.kind === "upsert" ? "upsert" : kind, table, values: { ...before?.values, ...values, id } } as const;
    unsaved.set(row, write);
    save(row, write);
  }

  function save(row: string, write: Write) {
    running++;
    writes++;
    const onSuccess = () => {
      if (unsaved.get(row) === write) unsaved.delete(row);
      settled();
    };
    (evolu[write.kind] as unknown as Mutate)(write.table, write.values, { onSuccess, onError: settled });
  }

  function settled() {
    running--;
    if (running > 0) return;
    const isSaved = unsaved.size === 0;
    if (health.peek() !== "temporary") health.value = isSaved ? "fine" : "full";
    if (!isSaved) retryTimer ??= setTimeout(retry, RETRY_WRITES);
    for (const resolve of waiting.splice(0)) resolve(isSaved);
  }

  function retry() {
    retryTimer = undefined;
    for (const [row, write] of unsaved) save(row, write);
  }

  const saved = async () => (running === 0 ? unsaved.size === 0 : new Promise<boolean>((resolve) => waiting.push(resolve)));

  async function load(table: string, ids?: readonly string[]): Promise<readonly RawRow[]> {
    const query = ids && ids.length <= MAX_IDS ? someRows(table, ids) : allRows(table);
    const rows = (await evolu.loadQuery(query, { cache: false })) as unknown as readonly RawRow[];
    for (const { id, isDeleted } of rows) if (isDeleted === 1) deleted.add(`${table} ${id}`);
    return rows;
  }

  /** Own changes are in the history, too. Reading waits for them, so it never brings back an older value. */
  async function readChanges(): Promise<void> {
    do {
      readAgain = false;
      await saved();
      const writesBefore = writes;
      const changes = (await evolu.loadQuery(changesAfter(position), { cache: false })) as unknown as readonly HistoryRow[];
      const idsOf = new Map<string, string[]>();
      for (const { table, row } of changes) idsOf.set(table, [...(idsOf.get(table) ?? []), idBytesToId(row)]);
      const tables = await Promise.all([...idsOf].map(async ([table, ids]) => ({ table, rows: await load(table, ids) })));
      if (writes !== writesBefore) {
        readAgain = true;
        continue;
      }
      position = changes.reduce((last, change) => Math.max(last, change.position), position);
      for (const { table, rows } of tables) for (const listener of listeners) listener(table, rows);
    } while (readAgain);
  }

  async function catchUp(): Promise<void> {
    if (isOver) return;
    readAgain = true;
    reading ??= readChanges().finally(() => {
      reading = null;
    });
    await reading;
  }

  const stops = [
    evolu.subscribeQuery(headQuery)(() => {
      const [head] = evolu.getQueryRows(headQuery);
      if (head && head.position !== null && head.position > position) void catchUp();
    }),
    syncState.subscribe(readSyncState),
  ];

  const relayStates = () => syncStateToRelaySyncStates(syncState.get(), evolu.name, appOwner.id);

  function readSyncState() {
    syncRelays.value = relayStates().map((relay) => ({
      address: relay.transport.label.replace(/\/$/, ""),
      state: stateOf(relay, sentBefore.get(relay.transport.id)),
    }));
  }

  async function end() {
    isOver = true;
    for (const stop of stops) stop();
    stopSync?.();
    clearTimeout(retryTimer);
    listeners.clear();
    await reading?.catch(() => {});
  }

  return {
    load: async (table) => (await load(table)).filter(({ isDeleted }) => isDeleted !== 1),
    write(table, id, values) {
      const wasDeleted = deleted.delete(`${table} ${id}`);
      mutate("upsert", table, id, { ...values, ...(wasDeleted && { isDeleted: 0 }) });
    },
    remove(table, id) {
      if (!isLocal(table)) deleted.add(`${table} ${id}`);
      mutate("update", table, id, { isDeleted: 1 });
    },
    saved,
    onChanges: (listener) => void listeners.add(listener),
    catchUp,
    useSyncRelays(addresses) {
      const urls = [...new Set(addresses.map((address) => WebSocketUrlFromString.orThrow(address)))];
      const [first, ...others] = urls.map((url) => ({ type: "WebSocket" as const, url }));
      const previous = stopSync;
      stopSync = first && evolu.useOwner(appOwner, { transports: [first, ...others] });
      previous?.();
      readSyncState();
    },
    syncAgain() {
      sentBefore = new Map(relayStates().map(({ transport, route }) => [transport.id, route.lastSentAt]));
      evolu.requestSync(appOwner.id);
      readSyncState();
    },
    syncRelays,
    health,
    async destroy() {
      await end();
      await evolu.deleteDatabase();
    },
    async close() {
      await end();
      await evolu[Symbol.asyncDispose]();
    },
  };
}

/** A database that cannot be opened never answers a query. Evolu says why in a store of its own. */
function refusal(errors: { get(): EvoluError | null; subscribe(listener: () => void): () => void }): Promise<never> {
  const earlier = errors.get();
  return new Promise((_, reject) => {
    const check = () => {
      const error = errors.get();
      if (error && error !== earlier) reject(new StorageRefused(error.type === "UnsupportedDbVersionError" ? "app too old" : "storage failed"));
    };
    errors.subscribe(check);
  });
}

export class StorageRefused extends Error {
  constructor(readonly reason: "app too old" | "storage failed") {
    super(reason);
  }
}

function stateOf(relay: Parameters<typeof relaySyncStateToStatus>[0], sentBefore: number | null | undefined): SyncRelay["state"] {
  const { type } = relaySyncStateToStatus(relay);
  if (type === "Synced") return relay.route.lastSentAt === sentBefore ? "syncing" : "synced"; // Not by time, because the clock can be set back.
  if (type === "Error") return "error";
  if (type === "Disconnected") return "unreachable";
  return relay.transport.connection.type === "Connecting" ? "connecting" : "syncing";
}


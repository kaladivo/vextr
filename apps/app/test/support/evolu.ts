import { existsSync, rmSync } from "node:fs";
import { connect, createServer, type AddressInfo, type Socket } from "node:net";
import {
  createBroadcastChannel,
  createConsole,
  createConsoleStoreOutput,
  createMessageChannel,
  createMessagePort,
  createRandomBytes,
  createRun,
  createSharedWorker,
  createWebSocket,
  createWorker,
  Name,
  ok,
  Port,
  testCreateLockManager,
  waitForAbort,
  type CreateSqliteDriver,
} from "@evolu/common";
import { createEvoluDeps, initSharedWorker, startDbWorker, type DbWorkerInit, type SharedWorkerInput, type SharedWorkerOutput } from "@evolu/common/local-first";
import { installPolyfills } from "@evolu/common/polyfills";
import { createNodeJsSqliteDriver, createRelay, createRelayDeps } from "@evolu/nodejs";
import { openEvolu } from "@/evolu/database";
// Bun has no `navigator.locks`. The package does not export its own.
import { lockManager as locks } from "../../../../node_modules/@evolu/react-native/dist/src/LockManager.js";

installPolyfills();

/** Evolu writes its files into the current directory, so a test changes to an empty one first. */
export async function startSyncRelay(port = 0, { name = `relay-${crypto.randomUUID()}`, host = "localhost" } = {}) {
  const relay = await createRun(createRelayDeps()).ok(
    createRelay({ port: Port.orThrow(port), name: Name.orThrow(name), isOwnerWithinQuota: () => true }),
  );
  return { url: `ws://${host}:${relay.port}`, relay };
}

/** Another address of a sync relay. While it is held, nothing gets through, and nobody is told. */
export async function startHoldableConnection(url: string) {
  const sockets = new Set<Socket>();
  let isHeld = false;
  const server = createServer((near) => {
    const far = connect(Number(new URL(url).port), "localhost");
    for (const [from, to] of [[near, far], [far, near]] as const) {
      sockets.add(from);
      from.on("data", (bytes) => to.write(bytes));
      from.on("error", () => {});
      from.on("close", () => {
        sockets.delete(from);
        to.destroy();
      });
      if (isHeld) from.pause();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "localhost", resolve));
  return {
    url: `ws://localhost:${(server.address() as AddressInfo).port}`,
    hold(next: boolean) {
      isHeld = next;
      for (const socket of sockets) if (next) socket.pause();
      else socket.resume();
    },
    stop() {
      server.close();
      for (const socket of sockets) socket.destroy();
    },
  };
}

/** SQLite whose disk can be full. */
function refusingWrites(isFull: () => boolean): CreateSqliteDriver {
  return (name, options) => async (run) => {
    const opened = await run(createNodeJsSqliteDriver(name, options));
    if (!opened.ok) return opened;
    const driver = opened.value;
    return ok({
      exec: (query) => driver.exec(query),
      prepare(sql) {
        const statement = driver.prepare(sql);
        return {
          exec(parameters) {
            if (isFull() && /^\s*(insert|update|delete)/i.test(sql)) throw new Error("database or disk is full");
            return statement.exec(parameters);
          },
          [Symbol.dispose]: () => statement[Symbol.dispose](),
        };
      },
      iterate: (query, onRow) => driver.iterate(query, onRow),
      deleteDatabase: () => driver.deleteDatabase(),
      export: () => driver.export(),
      [Symbol.dispose]: () => driver[Symbol.dispose](),
    });
  };
}

/** One device with the real database. It does not share anything with other devices in this process. */
export function createEvoluDevice({ isFull = () => false }: { readonly isFull?: () => boolean } = {}) {
  const name = crypto.randomUUID().replaceAll("-", "");
  const lockManager = testCreateLockManager(locks);
  const channel: typeof createBroadcastChannel = (channelName) => createBroadcastChannel(`${channelName}-${name}`);
  const createWorkerRun = () => {
    const output = createConsoleStoreOutput();
    return createRun({
      console: createConsole({ output, level: "error" }),
      consoleStoreOutputEntry: output.entry,
      createBroadcastChannel: channel,
      createMessageChannel,
      createMessagePort,
      createWebSocket,
      createSqliteDriver: refusingWrites(isFull),
      lockManager,
      randomBytes: createRandomBytes(),
      deleteDatabaseFiles: (file: string) => () => {
        for (const ending of ["", "-wal", "-shm", "-journal"]) if (existsSync(`${file}.db${ending}`)) rmSync(`${file}.db${ending}`);
        return ok();
      },
    });
  };
  const run = createRun(
    createEvoluDeps({
      createBroadcastChannel: channel,
      createMessageChannel,
      lockManager,
      createDbWorker: () => createWorker<DbWorkerInit>((self) => void createWorkerRun()(startDbWorker(self))),
      createStoredWorker: () =>
        createSharedWorker<SharedWorkerInput, SharedWorkerOutput>(
          (self) =>
            void createWorkerRun()(async (worker) => {
              await using _ = await worker.ok(initSharedWorker(self));
              return await worker(waitForAbort);
            }),
        ),
      getDevicePersistence: () => Promise.resolve("Persisted"),
      reloadApp: () => {},
    }),
  );
  return { open: (secret: Uint8Array) => openEvolu(run, secret, { appName: `test-${name.slice(0, 8)}` }) };
}

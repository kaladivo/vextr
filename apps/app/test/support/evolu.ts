import { existsSync, rmSync } from "node:fs";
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
} from "@evolu/common";
import { createEvoluDeps, initSharedWorker, startDbWorker, type DbWorkerInit, type SharedWorkerInput, type SharedWorkerOutput } from "@evolu/common/local-first";
import { installPolyfills } from "@evolu/common/polyfills";
import { createNodeJsSqliteDriver, createRelay, createRelayDeps } from "@evolu/nodejs";
import { openEvolu } from "@/evolu/database";
// Bun has no `navigator.locks`. The package does not export its own.
import { lockManager as locks } from "../../../../node_modules/@evolu/react-native/dist/src/LockManager.js";

installPolyfills();

/** Evolu writes its files into the current directory, so a test changes to an empty one first. */
export async function startSyncRelay(port = 0) {
  const relay = await createRun(createRelayDeps()).ok(
    createRelay({ port: Port.orThrow(port), name: Name.orThrow(`relay-${crypto.randomUUID()}`), isOwnerWithinQuota: () => true }),
  );
  return { url: `ws://localhost:${relay.port}`, relay };
}

/** One device with the real database. It does not share anything with other devices in this process. */
export function createEvoluDevice() {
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
      createSqliteDriver: createNodeJsSqliteDriver,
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

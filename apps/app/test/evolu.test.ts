import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTables, loadTables, rowId } from "@/engine/storage/tables";
import type { Database } from "@/engine/storage/database";
import { createEvoluDevice, startSyncRelay } from "./support/evolu";
import { eventually } from "./support/person";

const before = process.cwd();
let folder: string;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "vextr-evolu-"));
  process.chdir(folder);
});
afterAll(() => {
  process.chdir(before);
  rmSync(folder, { recursive: true, force: true });
});

const newSecret = () => crypto.getRandomValues(new Uint8Array(32));
async function openTables(database: Database) {
  const tables = createTables(() => database);
  await loadTables(tables, database);
  return tables;
}
const isSynced = (database: Database) => () => database.syncRelays.value.length > 0 && database.syncRelays.value.every(({ state }) => state === "synced");

test("rows sync between two devices, also when removed and written again", async () => {
  const { url } = await startSyncRelay();
  const secret = newSecret();
  const [first, second] = [await createEvoluDevice().open(secret), await createEvoluDevice().open(secret)];
  first.useSyncRelays([url]);
  const mine = await openTables(first);
  const id = rowId("mark");
  mine.mark.put(id, { offer: "a", saved: true });
  mine._wrap.put(rowId("wrap"), { at: 1 });
  await first.saved();
  await eventually(isSynced(first), "the first device is synced");

  second.useSyncRelays([url]);
  const theirs = await openTables(second);
  await eventually(isSynced(second), "the second device is synced");
  await second.catchUp();
  expect(theirs.mark.get(id)).toEqual({ id, offer: "a", saved: true, hidden: null, reported: null });
  // Tables with an underscore stay on the device.
  expect(theirs._wrap.rows().size).toBe(0);

  // Two devices change two columns of one row.
  theirs.mark.change(id, { hidden: true });
  mine.mark.change(id, { saved: false });
  await eventually(() => mine.mark.get(id)?.hidden === true && theirs.mark.get(id)?.saved === false, "both changes everywhere");

  theirs.mark.remove(id);
  await eventually(() => mine.mark.get(id) === undefined, "the removal");
  mine.mark.put(id, { offer: "a", saved: true, hidden: false });
  await eventually(() => theirs.mark.get(id)?.saved === true, "the return");
  await Promise.all([first.close(), second.close()]);
});

test("rows are there after a restart and gone after deleting the account", async () => {
  const [device, secret] = [createEvoluDevice(), newSecret()];
  const first = await device.open(secret);
  const tables = await openTables(first);
  for (let i = 0; i < 3000; i++) tables._wrap.put(rowId(String(i)), { at: i });
  await first.saved();
  await first.close();
  const again = await device.open(secret);
  expect((await openTables(again))._wrap.rows().size).toBe(3000);
  await again.destroy();
  const fresh = await device.open(secret);
  expect((await openTables(fresh))._wrap.rows().size).toBe(0);
  await fresh.close();
});

test("what a full disk refused is saved later, with the newest values", async () => {
  let isFull = false;
  const [device, secret] = [createEvoluDevice({ isFull: () => isFull }), newSecret()];
  const first = await device.open(secret);
  const tables = await openTables(first);
  const [kept, removed] = [rowId("kept"), rowId("removed")];
  tables.mark.put(removed, { offer: "b" });
  expect(await first.saved()).toBe(true);

  isFull = true;
  tables.mark.put(kept, { offer: "a", saved: true });
  tables.mark.remove(removed);
  expect(await first.saved()).toBe(false);
  expect(first.health.value).toBe("full");
  tables.mark.change(kept, { hidden: true });
  expect(await first.saved()).toBe(false);

  isFull = false;
  // Another row brings nothing of the others with it.
  tables._wrap.put(rowId("wrap"), { at: 1 });
  expect(await first.saved()).toBe(false);
  await eventually(() => first.health.value === "fine", "another try", 15_000);
  await first.close();
  const again = await device.open(secret);
  const rows = (await openTables(again)).mark.rows();
  expect([...rows.values()]).toEqual([{ id: kept, offer: "a", saved: true, hidden: true, reported: null }]);
  await again.close();
});

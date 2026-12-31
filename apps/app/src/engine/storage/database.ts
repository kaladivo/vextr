import type { ReadonlySignal } from "@preact/signals-core";
import type { RawRow, RawValue } from "./columns";

export type SyncRelay = {
  readonly address: string;
  /** `synced`: this relay and the device have the same data. */
  readonly state: "connecting" | "syncing" | "synced" | "unreachable" | "error";
};

/** `temporary`: a private window that may lose everything. `full`: some changes are not saved. They are tried again. */
export type StorageHealth = "fine" | "temporary" | "full";

/** Where the account is kept. Evolu in the app, plain maps in tests. */
export type Database = {
  load(table: string): Promise<readonly RawRow[]>;
  /** Changes made without waiting in between are saved together. */
  write(table: string, id: string, values: Readonly<Record<string, RawValue>>): void;
  remove(table: string, id: string): void;
  /** Waits for everything written so far. False when some of it is not on the disk. */
  saved(): Promise<boolean>;
  /** Rows that another device or tab changed. A deleted row has `isDeleted` 1. */
  onChanges(listener: (table: string, rows: readonly RawRow[]) => void): void;
  /** Reports everything that has arrived so far. */
  catchUp(): Promise<void>;
  useSyncRelays(addresses: readonly string[]): void;
  /** None counts as `synced` until it has answered this. After a sleep the state is still the one from before. */
  syncAgain(): void;
  readonly syncRelays: ReadonlySignal<readonly SyncRelay[]>;
  readonly health: ReadonlySignal<StorageHealth>;
  /** Removes it from this device. */
  destroy(): Promise<void>;
  close(): Promise<void>;
};

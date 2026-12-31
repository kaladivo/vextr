import { Database } from "bun:sqlite";
import { join } from "node:path";
import { MAX_VERIFIED_AGE } from "../lookup/attestations";

/** Not renamed with the services: a media server that finds no rows deletes its files. */
export const DATABASE_FILE = "node.sqlite";

/** What the parts of this package need. A service creates its own tables. */
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS counters (
    key TEXT, expires_at INTEGER, amount INTEGER NOT NULL,
    PRIMARY KEY (key, expires_at)
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS used_ids (
    id TEXT PRIMARY KEY, expires_at INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS quotas (
    identifier_hash TEXT PRIMARY KEY, remaining INTEGER NOT NULL,
    refilled_at INTEGER NOT NULL, granted_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS identifiers (
    id TEXT PRIMARY KEY, verified_at INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS ip_salts (
    day INTEGER PRIMARY KEY, salt BLOB NOT NULL
  );
`;

export function openDatabase(stateDirectory: string): Database {
  const db = new Database(join(stateDirectory, DATABASE_FILE), { create: true, strict: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run("PRAGMA synchronous = NORMAL");
  db.run("PRAGMA busy_timeout = 2000");
  // Overwrite deleted rows, so expired counters and salts are really gone.
  db.run("PRAGMA secure_delete = ON");
  db.run(SCHEMA);
  return db;
}

export function deleteExpired(db: Database, now: number): void {
  for (const table of ["counters", "used_ids", "quotas"])
    db.query(`DELETE FROM ${table} WHERE expires_at <= ?`).run(now);
  // No attestation older than that is accepted anyway.
  db.query("DELETE FROM identifiers WHERE verified_at <= ?").run(now - MAX_VERIFIED_AGE);
  db.run("PRAGMA wal_checkpoint(TRUNCATE)");
}

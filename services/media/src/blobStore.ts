import type { Database } from "bun:sqlite";
import { mkdirSync, readdirSync, renameSync, rmSync, statfsSync } from "node:fs";
import { join } from "node:path";
import { ApiError, type Clock, type Metrics } from "@vextr/server-kit";
import type { MediaConfig } from "./config";

export interface Blob {
  sha256: string;
  size: number;
  /** Keyed hash of blob and uploader, so the database does not group blobs by uploader. */
  owner: string;
  uploadedAt: number;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS blobs (
    sha256 TEXT PRIMARY KEY, size INTEGER NOT NULL,
    owner TEXT NOT NULL, uploaded_at INTEGER NOT NULL
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS blobs_by_age ON blobs (uploaded_at);
`;
const COLUMNS = "sha256, size, owner, uploaded_at AS uploadedAt";

/** Blobs as files named by their hash, plus one database row each. */
export class BlobStore {
  private readonly directory: string;
  private readonly uploads: string;

  constructor(
    private readonly db: Database,
    private readonly config: MediaConfig,
    private readonly clock: Clock,
    private readonly metrics: Metrics,
  ) {
    db.run(SCHEMA);
    this.directory = join(config.stateDirectory, "blobs");
    this.uploads = join(config.stateDirectory, "uploads");
    mkdirSync(this.uploads, { recursive: true });
    mkdirSync(this.directory, { recursive: true });
    // Only the files: a full disk has no space to create the directory again.
    for (const partial of readdirSync(this.uploads)) rmSync(join(this.uploads, partial));
  }

  path(sha256: string): string {
    return join(this.directory, sha256);
  }

  newUploadPath(): string {
    return join(this.uploads, crypto.randomUUID());
  }

  expiresAt(blob: Blob): number {
    return blob.uploadedAt + this.config.lifetime;
  }

  find(sha256: string): Blob | undefined {
    const blob = this.db
      .query<Blob, [string]>(`SELECT ${COLUMNS} FROM blobs WHERE sha256 = ?`)
      .get(sha256);
    return blob && this.expiresAt(blob) > this.clock() ? blob : undefined;
  }

  /**
   * Takes over a finished upload. Synchronous, so parallel uploads of one blob cannot interleave.
   * Uploading a known blob again only restarts its expiry, the first uploader stays the owner.
   */
  add(uploadPath: string, upload: Omit<Blob, "uploadedAt">): { blob: Blob; isNew: boolean } {
    const known = this.find(upload.sha256);
    const blob: Blob = { ...(known ?? upload), uploadedAt: this.clock() };
    if (known) {
      this.db
        .query("UPDATE blobs SET uploaded_at = ? WHERE sha256 = ?")
        .run(blob.uploadedAt, blob.sha256);
      return { blob, isNew: false };
    }
    this.deleteExpired();
    if (!this.makeRoom(blob.size))
      throw new ApiError(507, "insufficient_storage", "The disk of this server is full");
    renameSync(uploadPath, this.path(blob.sha256));
    this.db
      .query("INSERT INTO blobs (sha256, size, owner, uploaded_at) VALUES (?, ?, ?, ?)")
      .run(blob.sha256, blob.size, blob.owner, blob.uploadedAt);
    return { blob, isNew: true };
  }

  /** The file goes first, which gives a full disk the space to update the database. */
  delete(sha256: string): void {
    rmSync(this.path(sha256), { force: true });
    this.db.query("DELETE FROM blobs WHERE sha256 = ?").run(sha256);
  }

  cleanUp(): void {
    this.reconcile();
    this.deleteExpired();
    this.makeRoom(0);
  }

  private deleteExpired(): void {
    const expired = this.db
      .query<{ sha256: string }, [number]>("SELECT sha256 FROM blobs WHERE uploaded_at <= ?")
      .all(this.clock() - this.config.lifetime);
    for (const { sha256 } of expired) this.delete(sha256);
  }

  /** Deletes the oldest blobs until `size` more bytes fit. False when that was not enough. */
  private makeRoom(size: number): boolean {
    const { maxTotalBytes, minFreeBytes } = this.config;
    // The upload is on the disk already, so `size` only counts for the total.
    const missingOnDisk = minFreeBytes - this.freeBytes();
    if (missingOnDisk > 0) this.metrics.alert("disk_low");
    let missing = Math.max(missingOnDisk, this.totalSize() + size - maxTotalBytes);
    while (missing > 0) {
      const oldest = this.db
        .query<Blob, []>(`SELECT ${COLUMNS} FROM blobs ORDER BY uploaded_at LIMIT 1`)
        .get();
      if (!oldest) return false;
      this.delete(oldest.sha256);
      missing -= oldest.size;
    }
    return true;
  }

  private freeBytes(): number {
    const { bavail, bsize } = statfsSync(this.directory);
    return bavail * bsize;
  }

  private totalSize(): number {
    const row = this.db
      .query<{ total: number }, []>("SELECT coalesce(sum(size), 0) AS total FROM blobs")
      .get();
    return row?.total ?? 0;
  }

  /** A crash can leave a file without a row or a row without a file. Neither is usable. */
  private reconcile(): void {
    const orphans = new Set(readdirSync(this.directory));
    const rows = this.db.query<{ sha256: string }, []>("SELECT sha256 FROM blobs").all();
    const missing = rows.filter(({ sha256 }) => !orphans.delete(sha256));
    for (const orphan of orphans) rmSync(this.path(orphan), { force: true });
    for (const { sha256 } of missing) this.delete(sha256);
  }
}

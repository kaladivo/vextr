import type { Database } from "bun:sqlite";

export class UsedIds {
  constructor(private readonly db: Database) {}

  /** True the first time, false for every later use. */
  use(id: string, expiresAt: number): boolean {
    const result = this.db
      .query("INSERT INTO used_ids (id, expires_at) VALUES (?, ?) ON CONFLICT DO NOTHING")
      .run(id, expiresAt);
    return result.changes === 1;
  }

  isUsed(id: string): boolean {
    return this.db.query("SELECT 1 FROM used_ids WHERE id = ?").get(id) !== null;
  }
}

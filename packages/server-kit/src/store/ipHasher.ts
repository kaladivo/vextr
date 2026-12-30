import type { Database } from "bun:sqlite";
import { concatBytes, randomBytes } from "@noble/hashes/utils.js";
import { DAY, type Clock } from "../clock";
import { keyedHash } from "../keys";

/**
 * Turns an IP into a counter key. There are few enough IPv4 addresses to try them all, so the hash
 * also needs `key`, which is not in the database. The salt is deleted when its UTC day is over.
 */
export class IpHasher {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
    private readonly key: Uint8Array,
  ) {}

  hash(ip: string): string {
    return keyedHash(concatBytes(this.key, this.salt()), ip);
  }

  deleteOldSalts(): void {
    this.db.query("DELETE FROM ip_salts WHERE day < ?").run(this.today());
  }

  private today(): number {
    return Math.floor(this.clock() / DAY);
  }

  private salt(): Uint8Array {
    const day = this.today();
    const stored = this.db
      .query<{ salt: Uint8Array }, [number]>("SELECT salt FROM ip_salts WHERE day = ?")
      .get(day);
    if (stored) return stored.salt;
    this.deleteOldSalts();
    const salt = randomBytes(32);
    this.db.query("INSERT INTO ip_salts (day, salt) VALUES (?, ?)").run(day, salt);
    return salt;
  }
}

import type { Database } from "bun:sqlite";
import { ApiError } from "../http/errors";
import { keyedHash } from "../keys";

/**
 * When each identifier was last verified, under a keyed hash. A phone number can get a new owner,
 * and from then on the attestations of the former one are refused.
 */
export class Identifiers {
  constructor(
    private readonly db: Database,
    private readonly key: Uint8Array,
  ) {}

  /** With the domain, because a verifier could copy the public hashes of another one. */
  idOf({ domain, hash }: { domain: string; hash: string }): string {
    return keyedHash(this.key, `${domain}:${hash}`);
  }

  lastVerified(id: string): number | undefined {
    return this.db
      .query<{ verifiedAt: number }, [string]>(
        "SELECT verified_at AS verifiedAt FROM identifiers WHERE id = ?",
      )
      .get(id)?.verifiedAt;
  }

  /** True for an identifier that was never here. Throws when it was verified again after `verifiedAt`. */
  admit(id: string, verifiedAt: number): boolean {
    const known = this.lastVerified(id);
    if (known !== undefined && known > verifiedAt)
      throw new ApiError(403, "invalid_attestation", "The identifier was verified again since");
    if (known !== verifiedAt)
      this.db
        .query("INSERT OR REPLACE INTO identifiers (id, verified_at) VALUES (?, ?)")
        .run(id, verifiedAt);
    return known === undefined;
  }
}

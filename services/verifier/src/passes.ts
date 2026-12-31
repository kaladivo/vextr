import type { Database } from "bun:sqlite";
import { constants, createPrivateKey, generateKeyPairSync, privateDecrypt } from "node:crypto";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import {
  ApiError,
  invalidRequest,
  unauthorized,
  type AttestationVerifier,
  type Clock,
  type Identifiers,
  type Signature,
} from "@vextr/server-kit";
import { toBase64, type PassKeys, type PassResponse } from "@vextr/service-client/wire";

export const PASS_BYTES = 256;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS pass_keys (
    month TEXT PRIMARY KEY, private_key TEXT NOT NULL, modulus TEXT NOT NULL
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS passes (
    id TEXT, month TEXT, request TEXT NOT NULL,
    PRIMARY KEY (id, month)
  ) WITHOUT ROWID;
`;

export interface PassParts {
  attestations: AttestationVerifier;
  identifiers: Identifiers;
  db: Database;
  clock: Clock;
}

/**
 * `/pass`: signs one report key for each phone number and month without seeing it (RFC 9474). So one
 * person has one vote, and nobody can tell whose it is.
 */
export class Passes {
  constructor(private readonly parts: PassParts) {
    parts.db.run(SCHEMA);
  }

  /** Of this month and the two before. The first question in a month makes the key and forgets the oldest. */
  keys(): PassKeys {
    const { db } = this.parts;
    const [current, oldest] = [this.monthStart(0).slice(0, 7), this.monthStart(-2).slice(0, 7)];
    if (!this.privateKeyOf(current)) {
      for (const table of ["pass_keys", "passes"])
        db.query(`DELETE FROM ${table} WHERE month < ?`).run(oldest);
      const { privateKey } = generateKeyPairSync("rsa", { modulusLength: PASS_BYTES * 8 });
      const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
      const modulus = Buffer.from(privateKey.export({ format: "jwk" }).n ?? "", "base64url");
      db.query("INSERT INTO pass_keys (month, private_key, modulus) VALUES (?, ?, ?)").run(
        current,
        pem,
        toBase64(modulus),
      );
    }
    const known = db
      .query<{ month: string; modulus: string }, []>("SELECT month, modulus FROM pass_keys")
      .all();
    return Object.fromEntries(known.map(({ month, modulus }) => [month, modulus]));
  }

  /** The same request gets the same answer, for another device of this person or after a lost answer. */
  sign(body: Record<string, unknown>, { pubkey }: Signature): PassResponse {
    const { attestations, identifiers, db } = this.parts;
    const attestation = attestations.verify(body.attestation);
    if (pubkey !== attestation.pubkey) throw unauthorized("is not from the attested key");
    if (attestation.scheme !== "tel")
      throw new ApiError(403, "invalid_attestation", "Passes need a verified phone number");
    const id = identifiers.idOf(attestation);
    identifiers.admit(id, attestation.verifiedAt);

    const month = this.monthStart(0).slice(0, 7);
    if (body.month !== month) throw invalidRequest(`month must be ${month}`);
    const blinded = Buffer.from(typeof body.blinded === "string" ? body.blinded : "", "base64");
    const signed = this.signBlindly(month, blinded);
    const request = bytesToHex(sha256(blinded));
    db.query("INSERT OR IGNORE INTO passes (id, month, request) VALUES (?, ?, ?)").run(id, month, request);
    const first = db
      .query<{ request: string }, [string, string]>("SELECT request FROM passes WHERE id = ? AND month = ?")
      .get(id, month);
    if (first?.request !== request)
      throw new ApiError(429, "quota_exceeded", "This number has its pass for this month", {
        retryAfter: Date.parse(this.monthStart(1)) / 1000 - this.parts.clock(),
      });
    return { signed: toBase64(signed) };
  }

  /** BoringSSL blinds the operation and checks its result, as section 7.1 of the RFC asks. */
  private signBlindly(month: string, blinded: Uint8Array): Uint8Array {
    this.keys();
    const key = createPrivateKey(this.privateKeyOf(month) ?? "");
    try {
      return privateDecrypt({ key, padding: constants.RSA_NO_PADDING }, blinded);
    } catch {
      throw invalidRequest(`blinded must be ${PASS_BYTES} bytes in base64, and below the modulus`);
    }
  }

  private privateKeyOf(month: string): string | undefined {
    return this.parts.db
      .query<{ key: string }, [string]>("SELECT private_key AS key FROM pass_keys WHERE month = ?")
      .get(month)?.key;
  }

  /** Such as `2027-01-01T00:00:00.000Z`. */
  private monthStart(offset: number): string {
    const now = new Date(this.parts.clock() * 1000);
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset)).toISOString();
  }
}

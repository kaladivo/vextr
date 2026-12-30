import type { Database } from "bun:sqlite";
import type { OPRFKeys } from "@noble/curves/abstract/oprf.js";
import {
  createPacer,
  decodeElement,
  evaluateBatch,
  evaluatePayloadHash,
  fromBase64,
  isScheme,
  MAX_BATCH,
  PURPOSES,
  singleTag,
  toBase64,
  type Element,
  type EvaluateResponse,
  type OprfKeyName,
  type Pace,
  type Purpose,
  type Scheme,
} from "@vextr/service-client/wire";
import { HOUR, type Clock } from "../clock";
import type { LookupConfig } from "../config";
import { Queue } from "../http/concurrency";
import { ApiError, invalidRequest } from "../http/errors";
import { keyedHash, type OprfKeys } from "../keys";
import type { LookupQuotas } from "../store/lookupQuotas";
import type { UsedIds } from "../store/usedIds";
import type { Attestation, AttestationVerifier } from "./attestations";
import { challengeOf, checkChallengeEvent } from "./challengeEvents";
import type { Challenges } from "./challenges";

/** Longest time a batch may hold the event loop. */
const SLICE_MS = 10;
const ELEMENT_BYTES = 32;
const MAX_WAITING_BATCHES = 20;
/** How long a client that lost the answer can ask for the same batch again for free. */
const REPEAT_WINDOW = HOUR;

/** May refuse a lookup by throwing. `holder` is a keyed hash that stands for one verified identifier. */
export type Admission = (holder: string, verifier: string) => void;

export interface EvaluationParts {
  config: LookupConfig;
  oprfKeys: OprfKeys;
  challenges: Challenges;
  attestations: AttestationVerifier;
  quotas: LookupQuotas;
  usedIds: UsedIds;
  holderKey: Uint8Array;
  admit: Admission;
  db: Database;
  clock: Clock;
}

/** `/evaluate`: applies our secret keys to identifiers we cannot see. */
export class Evaluation {
  private readonly queue: Queue;

  constructor(private readonly parts: EvaluationParts) {
    this.queue = new Queue(parts.config.concurrentBatches, MAX_WAITING_BATCHES);
  }

  async evaluate(body: Record<string, unknown>): Promise<EvaluateResponse> {
    const scheme = parseScheme(body.scheme);
    const purposes = parsePurposes(body.purposes);
    const keys = purposes.map((purpose) => this.keyFor(scheme, purpose));
    const { encoded, bytes } = parseBlinded(body.blinded);

    const attestation = this.parts.attestations.verify(body.attestation);
    if (scheme === "tel" && attestation.scheme !== "tel")
      throw new ApiError(403, "invalid_attestation", "Phone lookups need a verified phone number");
    const auth = checkChallengeEvent(body.auth, this.parts.config.domain, this.parts.clock());
    if (auth.pubkey !== attestation.pubkey)
      throw new ApiError(400, "invalid_challenge", "auth is not signed by the attested key");
    const payloadHash = evaluatePayloadHash({ scheme, purposes, blinded: encoded });
    if (singleTag(auth, "payload") !== payloadHash)
      throw new ApiError(400, "invalid_challenge", "auth does not cover this request");

    return this.queue.run(async () => {
      const pace = createPacer(SLICE_MS);
      const elements = await parseElements(bytes, pace);
      this.parts.challenges.consume(challengeOf(auth));
      const remaining = this.charge(attestation, payloadHash, elements.length);
      return { results: await evaluateAll(keys, elements, pace), remaining };
    });
  }

  private keyFor(scheme: Scheme, purpose: Purpose): NamedKey {
    const name: OprfKeyName = `${scheme}/${purpose}/1`;
    const pair = this.parts.oprfKeys.get(name);
    if (!pair) throw invalidRequest(`This server has no key for ${scheme} ${purpose}`);
    return { purpose, name, pair };
  }

  /** All or nothing, so a refused lookup counts against no limit. */
  private charge(
    { hash, domain, verifiedAt }: Attestation,
    payloadHash: string,
    size: number,
  ): number {
    const { db, holderKey, admit, usedIds, quotas, clock } = this.parts;
    // With the domain, because a verifier could copy the public hashes of another one.
    const holder = keyedHash(holderKey, `${domain}:${hash}`);
    const batchId = `batch:${keyedHash(holderKey, `${holder}:${payloadHash}`)}`;
    return db.transaction(() => {
      const units = usedIds.isUsed(batchId) ? 0 : size;
      const result = quotas.take(holder, units, verifiedAt);
      if (!result.ok)
        throw new ApiError(429, "quota_exceeded", "Not enough lookups left", {
          remaining: result.remaining,
          retryAfter: result.retryAfter,
        });
      admit(holder, domain);
      usedIds.use(batchId, clock() + REPEAT_WINDOW);
      return result.remaining;
    })();
  }
}

interface NamedKey {
  purpose: Purpose;
  name: OprfKeyName;
  pair: OPRFKeys;
}

async function evaluateAll(
  keys: NamedKey[],
  elements: Element[],
  pace: Pace,
): Promise<EvaluateResponse["results"]> {
  const results: EvaluateResponse["results"] = {};
  for (const { purpose, name, pair } of keys) {
    const { evaluated, proof } = await evaluateBatch(pair, elements, pace);
    results[purpose] = { key: name, evaluated: evaluated.map(toBase64), proof: toBase64(proof) };
  }
  return results;
}

async function parseElements(encoded: Uint8Array[], pace: Pace): Promise<Element[]> {
  const elements: Element[] = [];
  for (const bytes of encoded) {
    elements.push(parseElement(bytes));
    await pace();
  }
  return elements;
}

function parseElement(bytes: Uint8Array): Element {
  try {
    return decodeElement(bytes);
  } catch {
    throw invalidRequest("blinded holds an invalid group element");
  }
}

function parseScheme(value: unknown): Scheme {
  if (!isScheme(value)) throw invalidRequest("scheme must be tel or nostr");
  return value;
}

const isPurpose = (entry: unknown): entry is Purpose => PURPOSES.some((name) => name === entry);

function parsePurposes(value: unknown): Purpose[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every(isPurpose) ||
    new Set(value).size !== value.length
  )
    throw invalidRequest(`purposes must be distinct values out of ${PURPOSES.join(", ")}`);
  return value;
}

function parseBlinded(value: unknown): { encoded: string[]; bytes: Uint8Array[] } {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_BATCH)
    throw invalidRequest(`blinded must hold 1 to ${MAX_BATCH} elements`);
  const encoded: string[] = [];
  const bytes: Uint8Array[] = [];
  for (const entry of value) {
    const element = typeof entry === "string" ? fromBase64(entry) : undefined;
    if (element?.length !== ELEMENT_BYTES)
      throw invalidRequest("blinded elements must be 32 bytes in base64");
    encoded.push(entry);
    bytes.push(element);
  }
  return { encoded, bytes };
}

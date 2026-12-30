import type { OPRFKeys } from "@noble/curves/abstract/oprf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { HOUR, type Clock } from "../clock";
import type { DirectoryConfig } from "../config";
import { Queue } from "../http/concurrency";
import { ApiError, invalidRequest } from "../http/errors";
import type { OprfKeys } from "../keys";
import { fromBase64, toBase64 } from "../shared/encoding";
import { isScheme, type Scheme } from "../shared/identifiers";
import { singleTag } from "../shared/nostrEvent";
import { createPacer, type Pace } from "../shared/pacer";
import {
  evaluatePayloadHash,
  MAX_BATCH,
  PURPOSES,
  type EvaluateResponse,
  type OprfKeyName,
  type Purpose,
} from "../shared/protocol";
import { decodeElement, evaluateBatch, type Element } from "../shared/voprfBatch";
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

/** `/evaluate`: applies our secret keys to identifiers we cannot see. */
export class Evaluation {
  private readonly queue: Queue;

  constructor(
    private readonly config: DirectoryConfig,
    private readonly oprfKeys: OprfKeys,
    private readonly challenges: Challenges,
    private readonly attestations: AttestationVerifier,
    private readonly quotas: LookupQuotas,
    private readonly usedIds: UsedIds,
    private readonly clock: Clock,
  ) {
    this.queue = new Queue(config.concurrentBatches, MAX_WAITING_BATCHES);
  }

  async evaluate(body: Record<string, unknown>): Promise<EvaluateResponse> {
    const scheme = parseScheme(body.scheme);
    const purposes = parsePurposes(body.purposes);
    const keys = purposes.map((purpose) => this.keyFor(scheme, purpose));
    const { encoded, bytes } = parseBlinded(body.blinded);

    const attestation = this.attestations.verify(body.attestation);
    if (scheme === "tel" && attestation.scheme !== "tel")
      throw new ApiError(403, "invalid_attestation", "Phone lookups need a verified phone number");
    const auth = checkChallengeEvent(body.auth, this.config.domain, this.clock());
    if (auth.pubkey !== attestation.pubkey)
      throw new ApiError(400, "invalid_challenge", "auth is not signed by the attested key");
    const payloadHash = evaluatePayloadHash({ scheme, purposes, blinded: encoded });
    if (singleTag(auth, "payload") !== payloadHash)
      throw new ApiError(400, "invalid_challenge", "auth does not cover this request");

    return this.queue.run(async () => {
      const pace = createPacer(SLICE_MS);
      const elements = await parseElements(bytes, pace);
      this.challenges.consume(challengeOf(auth));
      const remaining = this.charge(attestation, payloadHash, elements.length);
      return { results: await evaluateAll(keys, elements, pace), remaining };
    });
  }

  private keyFor(scheme: Scheme, purpose: Purpose): NamedKey {
    const name: OprfKeyName = `${scheme}/${purpose}/1`;
    const pair = this.oprfKeys.get(name);
    if (!pair) throw invalidRequest(`This directory has no key for ${scheme} ${purpose}`);
    return { purpose, name, pair };
  }

  private charge({ hash, verifiedAt }: Attestation, payloadHash: string, size: number): number {
    const batchId = `batch:${bytesToHex(sha256(utf8ToBytes(hash + payloadHash)))}`;
    const units = this.usedIds.isUsed(batchId) ? 0 : size;
    const result = this.quotas.take(hash, units, verifiedAt);
    const { remaining } = result;
    if (!result.ok)
      throw new ApiError(429, "quota_exceeded", "Not enough lookups left", {
        remaining,
        retryAfter: result.retryAfter,
      });
    this.usedIds.use(batchId, this.clock() + REPEAT_WINDOW);
    return remaining;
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

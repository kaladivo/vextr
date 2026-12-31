import type { Database } from "bun:sqlite";
import type { OPRFKeys } from "@noble/curves/abstract/oprf.js";
import {
  createPacer,
  decodeElement,
  evaluateBatch,
  fromBase64,
  isScheme,
  MAX_BATCH,
  toBase64,
  type Element,
  type EvaluateResponse,
  type Pace,
  type Scheme,
} from "@vextr/service-client/wire";
import { HOUR, type Clock } from "../clock";
import type { LookupConfig } from "../config";
import { unauthorized } from "../http/authorization";
import { Queue } from "../http/concurrency";
import { ApiError, invalidRequest } from "../http/errors";
import type { OprfKeys } from "../keys";
import type { Identifiers } from "../store/identifiers";
import type { LookupQuotas } from "../store/lookupQuotas";
import type { UsedIds } from "../store/usedIds";
import type { Attestation, AttestationVerifier } from "./attestations";
import type { Signature } from "./signedRequests";

/** Longest time a batch may hold the event loop. */
const SLICE_MS = 10;
const ELEMENT_BYTES = 32;
const MAX_WAITING_BATCHES = 20;
/** How long a client that lost the answer can ask for the same batch again for free. */
const REPEAT_WINDOW = HOUR;

/** Called for an identifier that was never here. May refuse the lookup by throwing. */
export type Admission = (verifier: string) => void;

export interface EvaluationParts {
  config: LookupConfig;
  oprfKeys: OprfKeys;
  attestations: AttestationVerifier;
  identifiers: Identifiers;
  quotas: LookupQuotas;
  usedIds: UsedIds;
  admitNew: Admission;
  db: Database;
  clock: Clock;
}

/** `/evaluate`: applies our secret key to identifiers we cannot see. */
export class Evaluation {
  private readonly queue: Queue;

  constructor(private readonly parts: EvaluationParts) {
    this.queue = new Queue(parts.config.concurrentBatches, MAX_WAITING_BATCHES);
  }

  async evaluate(
    body: Record<string, unknown>,
    { pubkey, payload }: Signature,
  ): Promise<EvaluateResponse> {
    const { scheme } = body;
    if (!isScheme(scheme)) throw invalidRequest("scheme must be tel or nostr");
    const keys = this.keysFor(scheme);
    const blinded = parseBlinded(body.blinded);

    const attestation = this.parts.attestations.verify(body.attestation);
    if (scheme === "tel" && attestation.scheme !== "tel")
      throw new ApiError(403, "invalid_attestation", "Phone lookups need a verified phone number");
    if (pubkey !== attestation.pubkey) throw unauthorized("is not from the attested key");

    return this.queue.run(async () => {
      const pace = createPacer(SLICE_MS);
      const elements = await parseElements(blinded, pace);
      const remaining = this.charge(attestation, payload, elements.length);
      const { evaluated, proof } = await evaluateBatch(keys, elements, pace);
      return { evaluated: evaluated.map(toBase64), proof: toBase64(proof), remaining };
    });
  }

  private keysFor(scheme: Scheme): OPRFKeys {
    for (const [name, keys] of this.parts.oprfKeys)
      if (name.startsWith(`${scheme}/`)) return keys;
    throw invalidRequest(`This server has no key for ${scheme}`);
  }

  /** A refusal for the quota still remembers the new holder of a number, so that the former one is out. */
  private charge(attestation: Attestation, payload: string, size: number): number {
    const { db, identifiers, admitNew, usedIds, quotas, clock } = this.parts;
    const { domain, verifiedAt } = attestation;
    const id = identifiers.idOf(attestation);
    // The payload holds the attestation, too, so nobody else can have the same one.
    const batchId = `batch:${payload}`;
    const result = db.transaction(() => {
      if (identifiers.admit(id, verifiedAt)) admitNew(domain);
      const units = usedIds.isUsed(batchId) ? 0 : size;
      const taken = quotas.take(id, units, verifiedAt);
      if (taken.ok) usedIds.use(batchId, clock() + REPEAT_WINDOW);
      return taken;
    })();
    if (result.ok) return result.remaining;
    const { remaining, retryAfter } = result;
    throw new ApiError(429, "quota_exceeded", "Not enough lookups left", { remaining, retryAfter });
  }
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

function parseBlinded(value: unknown): Uint8Array[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_BATCH)
    throw invalidRequest(`blinded must hold 1 to ${MAX_BATCH} elements`);
  return value.map((entry) => {
    const bytes = typeof entry === "string" ? fromBase64(entry) : undefined;
    if (bytes?.length !== ELEMENT_BYTES)
      throw invalidRequest("blinded elements must be 32 bytes in base64");
    return bytes;
  });
}

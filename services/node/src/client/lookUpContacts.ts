import type { OPRFBlind } from "@noble/curves/abstract/oprf.js";
import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { fromBase64, toBase64 } from "../shared/encoding";
import { schemeOf, type Scheme } from "../shared/identifiers";
import type { NostrEvent } from "../shared/nostrEvent";
import { createPacer, type Pace } from "../shared/pacer";
import {
  discoveryHash,
  MAX_BATCH,
  type EvaluateResponse,
  type OprfKeyName,
  type Purpose,
} from "../shared/protocol";
import { decodeElement, isBatchProofValid, type Element } from "../shared/voprfBatch";
import type { DirectoryClient } from "./directory";
import { UntrustedAnswerError } from "./http";
import type { Signer } from "./signer";

export interface LookupSource {
  directory: DirectoryClient;
  purposes: Purpose[];
  /** Grants lookups at this directory. May come from another directory that this one accepts. */
  attestation: NostrEvent;
  /** The attested key. */
  key: Signer;
}

export interface ContactLookup {
  identifier: string;
  /** In the order of `sources`. */
  answers: {
    domain: string;
    /** The `d` tag to query relays for. Set when `discovery` was asked for. */
    discoveryHash?: string;
    /** 64 secret bytes that everybody who saved this contact gets. Set for `circle`. */
    circleSecret?: Uint8Array;
  }[];
}

export interface LookupOptions {
  /** Contacts per request and per yielded chunk, at most 100. */
  chunkSize?: number;
  /** Longest time to hold the thread before the UI gets a turn. */
  sliceMs?: number;
}

interface BlindedContact extends OPRFBlind {
  identifier: string;
  input: Uint8Array;
}

interface Chunk {
  contacts: BlindedContact[];
  /** By source, in the order of `sources`. */
  answers: ContactLookup["answers"][];
}

/**
 * Looks contacts up without showing them to any directory. Yields chunk after chunk, so finished
 * contacts can be saved right away: every lookup costs quota. A chunk is only yielded when all
 * sources answered with a valid proof, otherwise this throws.
 *
 * After an error, iterate the same object again. It continues where it stopped and repeats the
 * failed request unchanged, which a directory does not charge again within an hour.
 */
export function lookUpContacts(
  sources: LookupSource[],
  identifiers: string[],
  { chunkSize = MAX_BATCH, sliceMs = 8 }: LookupOptions = {},
): AsyncIterable<ContactLookup[]> {
  const unique = [...new Set(identifiers)];
  const scheme = commonScheme(unique);
  const size = Math.max(1, Math.min(chunkSize, MAX_BATCH));
  const pace = createPacer(sliceMs);
  let start = 0;
  let unfinished: Chunk | undefined;

  async function* proceed(): AsyncGenerator<ContactLookup[]> {
    if (!scheme || start >= unique.length) return;
    // Otherwise one directory would charge for a chunk that another cannot complete.
    await Promise.all(sources.map(({ directory }) => directory.info()));
    while (start < unique.length) {
      unfinished ??= {
        contacts: await blindAll(unique.slice(start, start + size), pace),
        answers: [],
      };
      const { contacts, answers } = unfinished;
      for (const source of sources.slice(answers.length))
        answers.push(await askSource(source, scheme, contacts, pace));
      unfinished = undefined;
      start += size;
      yield contacts.map(({ identifier }, index) => ({
        identifier,
        answers: answers.flatMap((perContact) => perContact[index] ?? []),
      }));
    }
  }

  return { [Symbol.asyncIterator]: proceed };
}

function commonScheme(identifiers: string[]): Scheme | undefined {
  const [first, ...others] = new Set(identifiers.map(schemeOf));
  if (others.length > 0 || (identifiers.length > 0 && !first))
    throw new TypeError("Contacts must be canonical identifiers of one scheme");
  return first;
}

async function blindAll(identifiers: string[], pace: Pace): Promise<BlindedContact[]> {
  const contacts: BlindedContact[] = [];
  for (const identifier of identifiers) {
    const input = utf8ToBytes(identifier);
    contacts.push({ identifier, input, ...ristretto255_oprf.voprf.blind(input) });
    await pace();
  }
  return contacts;
}

async function askSource(
  { directory, purposes, attestation, key }: LookupSource,
  scheme: Scheme,
  contacts: BlindedContact[],
  pace: Pace,
): Promise<ContactLookup["answers"]> {
  const blinded = contacts.map((contact) => toBase64(contact.blinded));
  const { results } = await directory.evaluate({ scheme, purposes, blinded }, attestation, key);

  const answers: ContactLookup["answers"] = contacts.map(() => ({ domain: directory.domain }));
  for (const purpose of purposes) {
    const name: OprfKeyName = `${scheme}/${purpose}/1`;
    const publicKey = directory.pinnedOprfKey(name);
    const result = results[purpose];
    if (result?.key !== name)
      throw new UntrustedAnswerError(directory.domain, `did not answer with ${name}`);
    const outputs = await unblindAll(directory.domain, contacts, result, publicKey, pace);
    for (const [index, output] of outputs.entries()) {
      const answer = answers[index];
      if (!answer) continue;
      if (purpose === "discovery") answer.discoveryHash = discoveryHash(directory.domain, output);
      else answer.circleSecret = output;
    }
  }
  return answers;
}

async function unblindAll(
  domain: string,
  contacts: BlindedContact[],
  result: NonNullable<EvaluateResponse["results"][Purpose]>,
  publicKey: Uint8Array,
  pace: Pace,
): Promise<Uint8Array[]> {
  const evaluated = result.evaluated.map((element) => fromBase64(element) ?? new Uint8Array());
  const proof = fromBase64(result.proof) ?? new Uint8Array();
  if (!(await isAnswerValid(contacts, evaluated, publicKey, proof, pace)))
    throw new UntrustedAnswerError(domain, "sent a wrong proof");

  const outputs: Uint8Array[] = [];
  for (const [index, { input, blind }] of contacts.entries()) {
    const element = evaluated[index];
    if (!element) throw new UntrustedAnswerError(domain, "sent too few elements");
    // Finalize is the same in the OPRF and VOPRF modes. The proof was checked above.
    outputs.push(ristretto255_oprf.oprf.finalize(input, blind, element));
    await pace();
  }
  return outputs;
}

async function isAnswerValid(
  contacts: BlindedContact[],
  evaluated: Uint8Array[],
  publicKey: Uint8Array,
  proof: Uint8Array,
  pace: Pace,
): Promise<boolean> {
  try {
    const blinded = await decodeAll(
      contacts.map((contact) => contact.blinded),
      pace,
    );
    return await isBatchProofValid(
      publicKey,
      blinded,
      await decodeAll(evaluated, pace),
      proof,
      pace,
    );
  } catch {
    return false;
  }
}

async function decodeAll(encoded: Uint8Array[], pace: Pace): Promise<Element[]> {
  const elements: Element[] = [];
  for (const bytes of encoded) {
    elements.push(decodeElement(bytes));
    await pace();
  }
  return elements;
}

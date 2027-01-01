import { utf8ToBytes } from "@noble/hashes/utils.js";
import { fromBase64, toBase64 } from "./wire/encoding";
import { schemeOf, type Scheme } from "./wire/identifiers";
import type { NostrEvent } from "./wire/nostrEvent";
import { createPacer, type Pace } from "./wire/pacer";
import { discoveryHash, MAX_BATCH, type EvaluateResponse } from "./wire/protocol";
import { createNobleRistretto, inPairs, type Blinding, type Ristretto } from "./wire/ristretto";
import { finalize, hashInput, isBatchProofValid } from "./wire/voprfBatch";
import type { DirectoryClient } from "./directory";
import { UntrustedAnswerError } from "./http";
import type { Signer } from "./signer";

export interface LookupSource {
  directory: DirectoryClient;
  /** Allows lookups here. Comes from a verifier that this server accepts, or from itself. */
  attestation: NostrEvent;
  /** The attested key. */
  key: Signer;
}

export interface ContactLookup {
  identifier: string;
  /** In the order of `sources`. */
  answers: {
    domain: string;
    /** The `d` tag to query relays for. From a verifier. */
    discoveryHash?: string;
    /** 64 secret bytes that everybody who saved this contact gets. From a directory. */
    circleSecret?: Uint8Array;
  }[];
}

export interface LookupOptions {
  /** Contacts per request and per yielded chunk, at most 100. */
  chunkSize?: number;
  /** Longest time to hold the thread before the UI gets a turn. */
  sliceMs?: number;
  /** A native one does the curve work on another thread. By default @noble/curves does it on this one. */
  ristretto?: Ristretto;
}

interface BlindedContact extends Blinding {
  identifier: string;
  input: Uint8Array;
}

interface Tools {
  ristretto: Ristretto;
  pace: Pace;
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
  { chunkSize = MAX_BATCH, sliceMs, ristretto }: LookupOptions = {},
): AsyncIterable<ContactLookup[]> {
  const unique = [...new Set(identifiers)];
  const scheme = commonScheme(unique);
  const size = Math.max(1, Math.min(chunkSize, MAX_BATCH));
  const pace = createPacer(sliceMs);
  const tools: Tools = { ristretto: ristretto ?? createNobleRistretto(pace), pace };
  let start = 0;
  let unfinished: Chunk | undefined;

  async function* proceed(): AsyncGenerator<ContactLookup[]> {
    if (!scheme || start >= unique.length) return;
    // Otherwise one directory would charge for a chunk that another cannot complete.
    await Promise.all(sources.map(({ directory }) => directory.info()));
    while (start < unique.length) {
      unfinished ??= {
        contacts: await blindAll(unique.slice(start, start + size), tools),
        answers: [],
      };
      const { contacts, answers } = unfinished;
      for (const source of sources.slice(answers.length))
        answers.push(await askSource(source, scheme, contacts, tools));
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

async function blindAll(
  identifiers: string[],
  { ristretto, pace }: Tools,
): Promise<BlindedContact[]> {
  const hashes: Uint8Array[] = [];
  for (const identifier of identifiers) {
    hashes.push(hashInput(utf8ToBytes(identifier)));
    await pace();
  }
  return inPairs(identifiers, await ristretto.blind(hashes)).map(([identifier, blinding]) => ({
    identifier,
    input: utf8ToBytes(identifier),
    ...blinding,
  }));
}

async function askSource(
  { directory, attestation, key }: LookupSource,
  scheme: Scheme,
  contacts: BlindedContact[],
  tools: Tools,
): Promise<ContactLookup["answers"]> {
  const { domain } = directory;
  const { isCircle, publicKey } = directory.pinnedOprfKey(scheme);
  const blinded = contacts.map((contact) => toBase64(contact.blinded));
  const answer = await directory.evaluate({ scheme, blinded }, attestation, key);
  const outputs = await unblindAll(domain, contacts, answer, publicKey, tools);
  return outputs.map((output) =>
    isCircle
      ? { domain, circleSecret: output }
      : { domain, discoveryHash: discoveryHash(domain, output) },
  );
}

async function unblindAll(
  domain: string,
  contacts: BlindedContact[],
  answer: EvaluateResponse,
  publicKey: Uint8Array,
  tools: Tools,
): Promise<Uint8Array[]> {
  const evaluated = answer.evaluated.map((element) => fromBase64(element) ?? new Uint8Array());
  const proof = fromBase64(answer.proof) ?? new Uint8Array();
  if (!(await isAnswerValid(contacts, evaluated, publicKey, proof, tools)))
    throw new UntrustedAnswerError(domain, "sent a wrong proof");

  const elements = await tools.ristretto.unblind(
    evaluated,
    contacts.map(({ blind }) => blind),
  );
  const outputs: Uint8Array[] = [];
  for (const [{ input }, element] of inPairs(contacts, elements)) {
    outputs.push(finalize(input, element));
    await tools.pace();
  }
  return outputs;
}

async function isAnswerValid(
  contacts: BlindedContact[],
  evaluated: Uint8Array[],
  publicKey: Uint8Array,
  proof: Uint8Array,
  { ristretto, pace }: Tools,
): Promise<boolean> {
  const blinded = contacts.map((contact) => contact.blinded);
  try {
    return await isBatchProofValid(ristretto, publicKey, blinded, evaluated, proof, pace);
  } catch {
    return false;
  }
}

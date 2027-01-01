import { randomBytes } from "@noble/hashes/utils.js";
import type { Ristretto } from "@vextr/service-client/wire";
import type { NostrEvent } from "nostr-tools";
import type { NativeCrypto, Secp } from "../types";
import { unwrap, wrap } from "./giftWrap";

export type Timing = { name: string; count: number; milliseconds: number };

const SLICE_MS = 100;
const FILE_BYTES = 10_000_000;

/** Counts only the time spent in `operation`; the pauses between slices let the screen update. */
const measure = async (
  name: string,
  count: number,
  operation: (index: number) => unknown,
): Promise<Timing> => {
  let milliseconds = 0;
  for (let index = 0; index < count;) {
    const start = performance.now();
    while (index < count && performance.now() - start < SLICE_MS)
      operation(index++);
    milliseconds += performance.now() - start;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { name, count, milliseconds };
};

const measureOnce = async <Result>(
  name: string,
  run: () => Promise<Result>,
) => {
  const start = performance.now();
  const result = await run();
  const milliseconds = performance.now() - start;
  return { result, timing: { name, count: 1, milliseconds } };
};

export async function* benchmark(secp: Secp): AsyncGenerator<Timing> {
  const sk = randomBytes(32);
  const peerSk = randomBytes(32);
  const pk = secp.publicKey(sk);
  const peerPk = secp.publicKey(peerSk);
  const hash = randomBytes(32);
  const signature = secp.sign(hash, sk);

  yield await measure("publicKey", 1000, () => secp.publicKey(sk));
  yield await measure("sign", 1000, () => secp.sign(hash, sk));
  yield await measure("verify", 1000, () => secp.verify(signature, hash, pk));
  yield await measure("sharedX", 1000, () => secp.sharedX(sk, peerPk));

  const events: NostrEvent[] = [];
  const message = "x".repeat(200);
  yield await measure("gift wrap", 500, () =>
    events.push(wrap(secp, message, sk, peerPk)),
  );
  yield await measure("gift unwrap", 500, (index) =>
    unwrap(secp, events[index]!, peerSk),
  );
}

/** A lookup blinds once, and for each server takes two sums and unblinds. */
export async function* benchmarkLookup(
  ristretto: Ristretto,
): AsyncGenerator<Timing> {
  const hashes = Array.from({ length: 100 }, () => randomBytes(64));
  const blinding = await measureOnce("blind 100", () =>
    ristretto.blind(hashes),
  );
  yield blinding.timing;
  const elements = blinding.result.map(({ blinded }) => blinded);
  const scalars = blinding.result.map(({ blind }) => blind);
  const runs = {
    "weighted sum of 100": () => ristretto.weightedSum(elements, scalars),
    "unblind 100": () => ristretto.unblind(elements, scalars),
  };
  for (const [name, run] of Object.entries(runs))
    yield (await measureOnce<unknown>(name, run)).timing;
}

export async function* benchmarkFiles({
  aesGcmEncrypt,
  aesGcmDecrypt,
  sha256,
}: NativeCrypto): AsyncGenerator<Timing> {
  const data = new Uint8Array(FILE_BYTES).fill(7);
  const [key, nonce] = [randomBytes(32), randomBytes(12)];

  const sealed = await measureOnce("encrypt 10 MB", () =>
    aesGcmEncrypt(data, key, nonce),
  );
  yield sealed.timing;
  yield (
    await measureOnce("decrypt 10 MB", () =>
      aesGcmDecrypt(sealed.result, key, nonce),
    )
  ).timing;
  yield (await measureOnce("sha256 10 MB", () => sha256(data))).timing;
}

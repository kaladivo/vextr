import { bytesToHex, hexToBytes, randomBytes } from "@noble/hashes/utils.js";
import { extract } from "@noble/hashes/hkdf.js";
import { sha256 as nobleSha256 } from "@noble/hashes/sha2.js";
import {
  evaluateBatch,
  decodeElement,
  finalize,
  hashInput,
  isBatchProofValid,
} from "@vextr/service-client/wire";
import { ristretto255_oprf } from "@noble/curves/ed25519.js";
import * as noble from "../noble";
import type { NativeCrypto } from "../types";
import { unwrap, wrap } from "./giftWrap";
import bip340 from "./vectors/bip340.json";
import nip44 from "./vectors/nip44ConversationKey.json";
import rfc9497 from "./vectors/rfc9497.json";

type Check = {
  name: string;
  /** Throws when the check fails, otherwise says what it covered. */
  run: (crypto: NativeCrypto) => string | Promise<string>;
};

const RANDOM_ROUNDS = 50;
const NIP44_SALT = new TextEncoder().encode("nip44-v2");

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const assertEqual = (actual: Uint8Array, expected: Uint8Array, name: string) =>
  assert(
    actual instanceof Uint8Array && bytesToHex(actual) === bytesToHex(expected),
    `${name} differs`,
  );

const errorOf = async (run: () => unknown): Promise<string | undefined> => {
  try {
    await run();
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

const assertRejects = async (
  run: () => unknown,
  name: string,
  expected = "",
) => {
  const message = await errorOf(run);
  assert(message !== undefined, `${name} was accepted`);
  assert(message.includes(expected), `${name} failed with: ${message}`);
};

const assertBatchEqual = (
  actual: readonly Uint8Array[],
  expected: readonly Uint8Array[],
  name: string,
) => {
  assert(actual.length === expected.length, `${name}: another length`);
  expected.forEach((bytes, index) =>
    assertEqual(actual[index]!, bytes, `${name} ${index}`),
  );
};

const noPause = async () => {};

/** What a lookup sends and a server with new keys answers. */
const askOprfServer = async ({ ristretto }: NativeCrypto, size: number) => {
  const inputs = Array.from({ length: size }, () => randomBytes(20));
  const blindings = await ristretto.blind(inputs.map(hashInput));
  const blinded = blindings.map((blinding) => blinding.blinded);
  const keys = ristretto255_oprf.voprf.generateKeyPair();
  const { evaluated, proof } = await evaluateBatch(
    keys,
    blinded.map(decodeElement),
    noPause,
  );
  return { inputs, blindings, blinded, keys, evaluated, proof };
};

const replaceByte = (bytes: Uint8Array, index: number, value: number) => {
  const copy = bytes.slice();
  copy[index] = value;
  return copy;
};

const flipBit = (bytes: Uint8Array): Uint8Array => {
  const copy = bytes.slice();
  const position = randomBytes(1)[0]! % copy.length;
  copy[position]! ^= 1;
  return copy;
};

/** Data, key and nonce at different offsets of one buffer. */
const aesViews = (memory: Uint8Array) =>
  [
    memory.subarray(1001),
    memory.subarray(7, 39),
    memory.subarray(101, 113),
  ] as const;

export const checks: readonly Check[] = [
  {
    name: "BIP-340 vectors: public keys",
    run: ({ secp }) => {
      const signing = bip340.filter((vector) => vector.secretKey !== "");
      for (const { index, secretKey, publicKey } of signing)
        assertEqual(
          secp.publicKey(hexToBytes(secretKey)),
          hexToBytes(publicKey),
          `vector ${index}`,
        );
      return `${signing.length} vectors`;
    },
  },
  {
    name: "BIP-340 vectors: verify",
    run: async ({ secp }) => {
      let rejectedLengths = 0;
      for (const vector of bip340) {
        const verify = () =>
          secp.verify(
            hexToBytes(vector.signature),
            hexToBytes(vector.message),
            hexToBytes(vector.publicKey),
          );
        if (vector.message.length !== 64) {
          rejectedLengths += 1;
          await assertRejects(
            verify,
            `vector ${vector.index}`,
            "hash must be 32 bytes",
          );
        } else
          assert(
            verify() === vector.valid,
            `vector ${vector.index} should be ${vector.valid}`,
          );
      }
      return `${bip340.length - rejectedLengths} vectors, ${rejectedLengths} more refused because their message is not 32 bytes`;
    },
  },
  {
    name: "NIP-44 vectors: conversation keys",
    run: ({ secp }) => {
      for (const { sec1, pub2, conversation_key } of nip44.valid)
        assertEqual(
          extract(
            nobleSha256,
            secp.sharedX(hexToBytes(sec1), hexToBytes(pub2)),
            NIP44_SALT,
          ),
          hexToBytes(conversation_key),
          sec1,
        );
      return `${nip44.valid.length} vectors`;
    },
  },
  {
    name: "NIP-44 vectors: invalid keys throw",
    run: async ({ secp }) => {
      for (const { sec1, pub2, note } of nip44.invalid)
        await assertRejects(
          () => secp.sharedX(hexToBytes(sec1), hexToBytes(pub2)),
          note,
        );
      return `${nip44.invalid.length} vectors`;
    },
  },
  {
    name: "secp matches @noble on random inputs",
    run: ({ secp }) => {
      for (let round = 0; round < RANDOM_ROUNDS; round++) {
        const [sk, peerSk, hash] = [
          randomBytes(32),
          randomBytes(32),
          randomBytes(32),
        ];
        const pk = secp.publicKey(sk);
        const peerPk = noble.secp.publicKey(peerSk);
        assertEqual(pk, noble.secp.publicKey(sk), "public key");

        const signature = secp.sign(hash, sk);
        const nobleSignature = noble.secp.sign(hash, sk);
        assert(noble.secp.verify(signature, hash, pk), "@noble refused ours");
        assert(secp.verify(nobleSignature, hash, pk), "refused @noble's");
        assert(!secp.verify(flipBit(signature), hash, pk), "bad signature");
        assert(!secp.verify(signature, flipBit(hash), pk), "bad hash");
        assert(!secp.verify(signature, hash, peerPk), "bad public key");

        const shared = secp.sharedX(sk, peerPk);
        assertEqual(shared, noble.secp.sharedX(sk, peerPk), "shared x");
        assertEqual(shared, secp.sharedX(peerSk, pk), "shared x, other side");
      }
      return `${RANDOM_ROUNDS} rounds`;
    },
  },
  {
    name: "RFC 9497 vectors: unblinding, outputs and proofs",
    run: async ({ ristretto }) => {
      const publicKey = hexToBytes(rfc9497.publicKey);
      for (const vector of rfc9497.vectors) {
        const [inputs, blinds, blinded, evaluated, outputs] = [
          vector.inputs.map(hexToBytes),
          vector.blinds.map(hexToBytes),
          vector.blinded.map(hexToBytes),
          vector.evaluated.map(hexToBytes),
          vector.outputs.map(hexToBytes),
        ];
        const elements = await ristretto.unblind(evaluated, blinds);
        assertBatchEqual(
          elements.map((element, index) => finalize(inputs[index]!, element)),
          outputs,
          "output",
        );

        const [blinding] = await ristretto.blind([hashInput(inputs[0]!)]);
        assertBatchEqual(
          await ristretto.unblind([blinding!.blinded], [blinding!.blind]),
          await ristretto.unblind([blinded[0]!], [blinds[0]!]),
          "element of an input",
        );
        assert(
          await isBatchProofValid(
            ristretto,
            publicKey,
            blinded,
            evaluated,
            hexToBytes(vector.proof),
            noPause,
          ),
          "refused a proof",
        );
      }
      return `${rfc9497.vectors.length} vectors`;
    },
  },
  {
    name: "ristretto matches @noble on random inputs",
    run: async ({ ristretto }) => {
      const sizes = [1, 2, 25, 100];
      for (const size of sizes) {
        const hashes = Array.from({ length: size }, () => randomBytes(64));
        const ours = await ristretto.blind(hashes);
        const theirs = await noble.ristretto.blind(hashes);
        const elements = await ristretto.unblind(
          theirs.map(({ blinded }) => blinded),
          theirs.map(({ blind }) => blind),
        );
        assertBatchEqual(
          elements,
          await noble.ristretto.unblind(
            ours.map(({ blinded }) => blinded),
            ours.map(({ blind }) => blind),
          ),
          "element of a hash",
        );
        const weights = ours.map(({ blind }) => blind);
        assertEqual(
          await ristretto.weightedSum(elements, weights),
          await noble.ristretto.weightedSum(elements, weights),
          "weighted sum",
        );
        const blinds = [...ours, ...theirs].map(({ blind }) =>
          bytesToHex(blind),
        );
        assert(new Set(blinds).size === 2 * size, "a blind repeated");
      }
      return `batches of ${sizes.join(", ")}`;
    },
  },
  {
    name: "a batch is what a whole VOPRF by @noble gives",
    run: async (crypto) => {
      const batch = await askOprfServer(crypto, 25);
      const { inputs, blindings, blinded, keys, evaluated, proof } = batch;
      const elements = await crypto.ristretto.unblind(
        evaluated,
        blindings.map(({ blind }) => blind),
      );
      assertBatchEqual(
        elements.map((element, index) => finalize(inputs[index]!, element)),
        ristretto255_oprf.voprf.finalizeBatch(
          inputs.map((input, index) => ({
            input,
            blind: blindings[index]!.blind,
            blinded: blinded[index]!,
            evaluated: evaluated[index]!,
          })),
          keys.publicKey,
          proof,
        ),
        "output",
      );
      return "25 outputs";
    },
  },
  {
    name: "a server that lies is refused",
    run: async (crypto) => {
      const batch = await askOprfServer(crypto, 5);
      const { blinded, keys, evaluated, proof } = batch;
      const other = await askOprfServer(crypto, 5);
      const accepts = (change: Partial<typeof batch>, key = keys.publicKey) => {
        const answer = { evaluated, proof, ...change };
        return isBatchProofValid(
          crypto.ristretto,
          key,
          blinded,
          answer.evaluated,
          answer.proof,
          noPause,
        ).catch(() => false);
      };
      assert(await accepts({}), "refused an honest answer");
      const lies: readonly [string, Promise<boolean>][] = [
        ["changed challenge", accepts({ proof: replaceByte(proof, 0, proof[0]! ^ 1) })],
        ["changed response", accepts({ proof: replaceByte(proof, 32, proof[32]! ^ 1) })],
        ["proof of zeros", accepts({ proof: new Uint8Array(64) })],
        ["proof out of range", accepts({ proof: new Uint8Array(64).fill(255) })],
        ["short proof", accepts({ proof: proof.slice(1) })],
        ["proof of others", accepts({ proof: other.proof })],
        ["answers of others", accepts({ evaluated: other.evaluated })],
        ["other order", accepts({ evaluated: evaluated.toReversed() })],
        ["missing answer", accepts({ evaluated: evaluated.slice(1) })],
        ["the question as the answer", accepts({ evaluated: blinded })],
        ["identity", accepts({ evaluated: [new Uint8Array(32), ...evaluated.slice(1)] })],
        ["another key", accepts({}, other.keys.publicKey)],
      ];
      for (const [name, accepted] of lies)
        assert(!(await accepted), `${name} was accepted`);
      return `${lies.length} lies`;
    },
  },
  {
    name: "ristretto refuses bad input",
    run: async ({ ristretto }) => {
      const [good] = await noble.ristretto.blind([randomBytes(64)]);
      const { blind, blinded } = good!;
      const identity = new Uint8Array(32);
      const all255 = new Uint8Array(32).fill(255);
      const badElements = [
        identity,
        all255,
        // p + 1, which is 1 in another encoding.
        replaceByte(replaceByte(all255, 0, 0xee), 31, 0x7f),
        // Negative.
        replaceByte(identity, 0, 1),
        // The base point of Ed25519 is not an encoding of ristretto255.
        replaceByte(new Uint8Array(32).fill(0x66), 0, 0x58),
      ];
      for (const [index, bad] of badElements.entries()) {
        const name = `bad element ${index}`;
        // Also behind a good one.
        await assertRejects(
          () => ristretto.unblind([blinded, bad], [blind, blind]),
          name,
        );
        await assertRejects(
          () => ristretto.weightedSum([blinded, bad], [blind, blind]),
          name,
        );
      }
      await assertRejects(
        () => ristretto.unblind([blinded], [identity]),
        "blind of zero",
      );
      const cases: readonly [string, () => unknown][] = [
        ["hash must be 64", () => ristretto.blind([blind])],
        ["element must be 32", () => ristretto.unblind([blind.slice(1)], [blind])],
        ["blind must be 32", () => ristretto.unblind([blinded], [new Uint8Array()])],
        ["weight must be 32", () => ristretto.weightedSum([blinded], [randomBytes(64)])],
        ["batch size mismatch", () => ristretto.unblind([blinded, blinded], [blind])],
        ["batch size mismatch", () => ristretto.weightedSum([blinded], [blind, blind])],
      ];
      for (const [message, run] of cases)
        await assertRejects(run, message, message);
      return `${badElements.length} elements, ${cases.length} lengths`;
    },
  },
  {
    name: "signing uses fresh randomness",
    run: ({ secp }) => {
      const [hash, sk] = [randomBytes(32), randomBytes(32)];
      const signatures = Array.from({ length: 20 }, () =>
        bytesToHex(secp.sign(hash, sk)),
      );
      assert(new Set(signatures).size === 20, "a signature repeated");
      return "20 different signatures of one hash";
    },
  },
  {
    name: "inputs are read through their view and left unchanged",
    run: ({ secp }) => {
      const memory = randomBytes(200);
      const before = memory.slice();
      const [sk, hash] = [memory.subarray(7, 39), memory.subarray(101, 133)];
      const signature = secp.sign(hash, sk);
      assertEqual(secp.publicKey(sk), noble.secp.publicKey(sk), "public key");
      assert(
        noble.secp.verify(signature, hash, secp.publicKey(sk)),
        "signature over a view",
      );
      assertEqual(memory, before, "input memory");
      return "ok";
    },
  },
  {
    name: "secp refuses bad input",
    run: async ({ secp }) => {
      const sk = randomBytes(32);
      const hash = randomBytes(32);
      const pk = noble.secp.publicKey(sk);
      const sig = noble.secp.sign(hash, sk);
      const lengths = [0, 1, 31, 33, 63, 64, 65, 100_000];
      for (const length of lengths) {
        const bad = new Uint8Array(length).fill(1);
        const cases: readonly [string, () => unknown][] = [
          ["secret key must be 32 bytes", () => secp.publicKey(bad)],
          ["secret key must be 32 bytes", () => secp.sign(hash, bad)],
          ["secret key must be 32 bytes", () => secp.sharedX(bad, pk)],
          ["hash must be 32 bytes", () => secp.sign(bad, sk)],
          ["hash must be 32 bytes", () => secp.verify(sig, bad, pk)],
          ["public key must be 32 bytes", () => secp.verify(sig, hash, bad)],
          ["public key must be 32 bytes", () => secp.sharedX(sk, bad)],
        ];
        for (const [message, run] of cases)
          await assertRejects(run, `${length} bytes`, message);
        if (length !== 64)
          await assertRejects(
            () => secp.verify(bad, hash, pk),
            `${length} bytes`,
            "signature must be 64 bytes",
          );
      }

      const outOfRange = [new Uint8Array(32), new Uint8Array(32).fill(0xff)];
      for (const key of outOfRange) {
        await assertRejects(() => secp.publicKey(key), "invalid secret key");
        await assertRejects(() => secp.sign(hash, key), "invalid secret key");
        await assertRejects(() => secp.sharedX(key, pk), "invalid secret key");
      }
      assert(!secp.verify(sig, hash, outOfRange[1]!), "invalid public key");

      const wrongTypes: readonly unknown[] = [
        undefined,
        null,
        1,
        "00".repeat(32),
        Array.from(sk),
        new Uint16Array(32),
        sk.slice().buffer,
        { length: 32, byteLength: 1e9, byteOffset: 0, buffer: sk.buffer },
      ];
      for (const wrong of wrongTypes) {
        // Callers without type checking can pass anything; it must throw, not crash.
        const bytes = wrong as Uint8Array;
        for (const run of [
          () => secp.publicKey(bytes),
          () => secp.sign(hash, bytes),
          () => secp.verify(bytes, hash, pk),
          () => secp.sharedX(sk, bytes),
        ])
          await assertRejects(run, String(wrong), "must be a Uint8Array");
      }
      return `${lengths.length} lengths, ${outOfRange.length} keys out of range, ${wrongTypes.length} wrong types`;
    },
  },
  {
    name: "AES-256-GCM matches the GCM specification, test case 14",
    run: async ({ aesGcmEncrypt }) => {
      assertEqual(
        await aesGcmEncrypt(
          new Uint8Array(16),
          new Uint8Array(32),
          new Uint8Array(12),
        ),
        hexToBytes(
          "cea7403d4d606b6e074ec5d3baf39d18d0d1c8a799996bf0265b98b5d48ab919",
        ),
        "ciphertext",
      );
      return "ok";
    },
  },
  {
    name: "AES-GCM and SHA-256 match @noble on random inputs",
    run: async ({ aesGcmEncrypt, aesGcmDecrypt, sha256 }) => {
      const sizes = [0, 1, 15, 16, 17, 55, 64, 1000, 65_536];
      for (const size of sizes) {
        const [data, key, nonce] = [
          randomBytes(size),
          randomBytes(32),
          randomBytes(12),
        ];
        const sealed = await aesGcmEncrypt(data, key, nonce);
        assertEqual(
          sealed,
          await noble.aesGcmEncrypt(data, key, nonce),
          `ciphertext of ${size} bytes`,
        );
        assertEqual(await aesGcmDecrypt(sealed, key, nonce), data, "plaintext");
        assertEqual(await sha256(data), nobleSha256(data), "SHA-256");
      }
      return `sizes ${sizes.join(", ")}`;
    },
  },
  {
    name: "AES-GCM and SHA-256 read views, once, at the call",
    run: async ({ aesGcmEncrypt, aesGcmDecrypt, sha256 }) => {
      const memory = randomBytes(65_536);
      const before = memory.slice();
      const [data, key, nonce] = aesViews(memory);
      const expected = await noble.aesGcmEncrypt(...aesViews(before));

      const sealing = aesGcmEncrypt(data, key, nonce);
      const hashing = sha256(data);
      assertEqual(memory, before, "input memory");
      memory.fill(0);
      assertEqual(await sealing, expected, "ciphertext");
      assertEqual(await hashing, nobleSha256(aesViews(before)[0]), "SHA-256");

      memory.set(before);
      const padded = new Uint8Array(expected.length + 9);
      padded.set(expected, 9);
      const opening = aesGcmDecrypt(padded.subarray(9), key, nonce);
      padded.fill(0);
      assertEqual(await opening, aesViews(before)[0], "plaintext");
      assertEqual(memory, before, "input memory after the call");
      return "ok";
    },
  },
  {
    name: "AES-GCM refuses changed data and bad input",
    run: async ({ aesGcmEncrypt, aesGcmDecrypt }) => {
      const [data, key, nonce] = [
        randomBytes(100),
        randomBytes(32),
        randomBytes(12),
      ];
      const sealed = await aesGcmEncrypt(data, key, nonce);
      const cases: readonly [string, () => unknown][] = [
        ["changed data", () => aesGcmDecrypt(flipBit(sealed), key, nonce)],
        ["wrong key", () => aesGcmDecrypt(sealed, flipBit(key), nonce)],
        ["wrong nonce", () => aesGcmDecrypt(sealed, key, flipBit(nonce))],
        ["cut data", () => aesGcmDecrypt(sealed.slice(0, -1), key, nonce)],
        ["15 bytes", () => aesGcmDecrypt(sealed.slice(0, 15), key, nonce)],
        ["no data", () => aesGcmDecrypt(new Uint8Array(), key, nonce)],
      ];
      for (const [name, run] of cases) await assertRejects(run, name);
      for (const length of [0, 16, 24, 31, 33])
        await assertRejects(
          () => aesGcmEncrypt(data, new Uint8Array(length), nonce),
          `${length}-byte key`,
          "key must be 32 bytes",
        );
      for (const length of [0, 11, 13, 16])
        await assertRejects(
          () => aesGcmEncrypt(data, key, new Uint8Array(length)),
          `${length}-byte nonce`,
          "nonce must be 12 bytes",
        );
      return "ok";
    },
  },
  {
    name: "10 MB file round trip",
    run: async ({ aesGcmEncrypt, aesGcmDecrypt, sha256 }) => {
      const data = new Uint8Array(10_000_000).fill(7);
      const [key, nonce] = [randomBytes(32), randomBytes(12)];
      const opened = await aesGcmDecrypt(
        await aesGcmEncrypt(data, key, nonce),
        key,
        nonce,
      );
      assert(opened.length === data.length, "length changed");
      assertEqual(await sha256(opened), await sha256(data), "content");
      return "ok";
    },
  },
  {
    name: "gift wraps cross between this Secp and @noble",
    run: async ({ secp }) => {
      const [alice, bob] = [randomBytes(32), randomBytes(32)];
      const [alicePk, bobPk] = [
        noble.secp.publicKey(alice),
        noble.secp.publicKey(bob),
      ];
      for (const [sender, receiver] of [
        [secp, noble.secp],
        [noble.secp, secp],
      ] as const) {
        const event = wrap(sender, "ahoj", alice, bobPk);
        const rumor = unwrap(receiver, event, bob);
        assert(rumor.content === "ahoj", "content changed");
        assert(rumor.pubkey === bytesToHex(alicePk), "sender changed");
        await assertRejects(() => unwrap(receiver, event, alice), "wrong key");
      }
      return "both directions";
    },
  },
];

export const runCheck = async (
  check: Check,
  crypto: NativeCrypto,
): Promise<{ passed: boolean; detail: string }> => {
  try {
    return { passed: true, detail: await check.run(crypto) };
  } catch (error) {
    return { passed: false, detail: String(error) };
  }
};

import { bytesToHex, hexToBytes, randomBytes } from "@noble/hashes/utils.js";
import { extract } from "@noble/hashes/hkdf.js";
import { sha256 as nobleSha256 } from "@noble/hashes/sha2.js";
import * as noble from "../noble";
import type { NativeCrypto } from "../types";
import { unwrap, wrap } from "./giftWrap";
import bip340 from "./vectors/bip340.json";
import nip44 from "./vectors/nip44ConversationKey.json";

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

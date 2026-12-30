# @vextr/native-crypto

secp256k1, AES-256-GCM and SHA-256 with one interface on every platform.

    import { secp, aesGcmEncrypt, aesGcmDecrypt, sha256 } from "@vextr/native-crypto";

- iOS and Android: a local Expo module (`src/crypto.native.ts`). `secp` calls are synchronous; AES and SHA-256 run off the JS thread.
- Web and Bun: `@noble` (`src/crypto.ts`, `src/noble.ts`).

`secp` fits the `Secp` interface of the core library. Hashes are always 32 bytes and GCM nonces always 12.

## Secrets in memory

The Swift, Kotlin and C code overwrites its copies of secret keys after use. These copies stay until their memory is reused:

- the caller's JavaScript arrays,
- results on their way back to JavaScript, which include the shared x coordinate and decrypted data,
- the platforms' own copies of the AES key,
- on Android, copies the garbage collector made while moving an array.

## Tests

- `bun test` runs `src/dev/checks.ts` against the web entry.
- The `dev-crypto` screen of the app runs the same checks against the native module, and times both.

## Vendored code

`vendor/secp256k1` is bitcoin-core/secp256k1 v0.8.0, MIT (`COPYING` is included), commit 6e2c8bc4ecdc6e71dbe7a368f360d8d453ce435d. It holds the extrakeys, schnorrsig and ecdh modules and the shared sources, unmodified.
`bun run vendor:secp256k1` clones the release tag, checks its commit and copies the files. To upgrade, change `TAG` and `COMMIT` in `vendor/update-secp256k1.sh`, compare the commit with the signed tag on GitHub, and rerun all tests.

Test vectors in `src/dev/vectors`:
- `bip340.json`: bitcoin/bips `bip-0340/test-vectors.csv` at 200f9b26fe0a2f235a2af8b30c4be9f12f6bc9cb, converted to JSON.
- `nip44ConversationKey.json`: the conversation key part of paulmillr/nip44 `nip44.vectors.json` at 1f8dba1707d065b39329b75012a13a6d1d8124f5. The full file has the SHA-256 that NIP-44 states, 269ed0f69e4c192512cc779e78c555090cebc7c785b609e338a62afc3ce25040.

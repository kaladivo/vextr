# @vextr/native-crypto

secp256k1, ristretto255, AES-256-GCM and SHA-256 with one interface on every platform.

    import { secp, ristretto, aesGcmEncrypt, aesGcmDecrypt, sha256 } from "@vextr/native-crypto";

- iOS and Android: a local Expo module (`src/crypto.native.ts`). `secp` calls are synchronous; `ristretto`, AES and SHA-256 run off the JS thread.
- Web and Bun: `@noble` (`src/crypto.ts`, `src/noble.ts`). For `ristretto` it is the default of `@vextr/service-client`.

`secp` fits the `Secp` interface of the core library. Hashes are always 32 bytes and GCM nonces always 12.

`ristretto` has the `Ristretto` interface of `@vextr/service-client`: the slow part of the contact check (RFC 9497 VOPRF), for a batch at once. Hashing and the check of the proof stay in TypeScript, in `packages/service-client/src/wire/voprfBatch.ts`. On phones, blinds come from `arc4random_buf`, and multiplications and inversions are the constant-time ones of libsodium. Malformed elements and the identity are refused.

One contact at three servers, in a release build on an emulator on an Apple M1 Max: 145 ms of curve work with `@noble` on Hermes, less than 1 ms natively. A check of 1,000 contacts went from about 6 minutes to between 38 and 53 seconds.

## Secrets in memory

The Swift, Kotlin and C code overwrites its copies of secret keys after use. These copies stay until their memory is reused:

- the caller's JavaScript arrays,
- results on their way back to JavaScript, which include the shared x coordinate, decrypted data, blinds and unblinded elements,
- the platforms' own copies of the AES key,
- on Android, copies the garbage collector made while moving an array.

## Tests

- `bun test` runs `src/dev/checks.ts` against the web entry.
- The `dev-crypto` screen of the app runs the same checks against the native module, and times both. Nothing in the app leads there: open `vextr://dev-crypto`.

## Vendored code

`vendor/secp256k1` is bitcoin-core/secp256k1 v0.8.0, MIT (`COPYING` is included), commit 6e2c8bc4ecdc6e71dbe7a368f360d8d453ce435d. It holds the extrakeys, schnorrsig and ecdh modules and the shared sources, unmodified.
`bun run vendor:secp256k1` clones the release tag, checks its commit and copies the files. To upgrade, change `TAG` and `COMMIT` in `vendor/update-secp256k1.sh`, compare the commit with the signed tag on GitHub, and rerun all tests.

`vendor/libsodium` is jedisct1/libsodium 1.0.22, ISC (`LICENSE` is included), commit 77e1ce5d6dee871c49ef211222ba18ef0c486bda. It holds only the files that ristretto255 needs, unmodified. They are the same in the release archive, whose minisign signature was checked with the key from the libsodium documentation.
`bun run vendor:libsodium` does the same as above. `cpp/libsodium_build.c` compiles the files with the settings of libsodium's configure script, and stands in for the two functions that they call in files that are not here.

Test vectors in `src/dev/vectors`:
- `bip340.json`: bitcoin/bips `bip-0340/test-vectors.csv` at 200f9b26fe0a2f235a2af8b30c4be9f12f6bc9cb, converted to JSON.
- `nip44ConversationKey.json`: the conversation key part of paulmillr/nip44 `nip44.vectors.json` at 1f8dba1707d065b39329b75012a13a6d1d8124f5. The full file has the SHA-256 that NIP-44 states, 269ed0f69e4c192512cc779e78c555090cebc7c785b609e338a62afc3ce25040.
- `rfc9497.json`: RFC 9497 appendix A.1.2, ristretto255-SHA512 in VOPRF mode, converted to JSON.

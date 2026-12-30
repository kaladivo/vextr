#!/bin/sh
# Refreshes vendor/secp256k1 from the pinned upstream release.
# Git object ids are content hashes, so matching COMMIT proves the files are the ones that were tagged.
set -eu

TAG=v0.8.0
COMMIT=6e2c8bc4ecdc6e71dbe7a368f360d8d453ce435d

target="$(cd "$(dirname "$0")" && pwd)/secp256k1"
checkout="$(mktemp -d)"
trap 'rm -rf "$checkout"' EXIT

git -c advice.detachedHead=false clone -q --depth 1 --branch "$TAG" \
  https://github.com/bitcoin-core/secp256k1.git "$checkout"
actual="$(git -C "$checkout" rev-parse HEAD)"
if [ "$actual" != "$COMMIT" ]; then
  echo "$TAG is $actual, expected $COMMIT" >&2
  exit 1
fi

rm -rf "$target"
mkdir -p "$target"
cd "$checkout"
{
  echo COPYING
  ls include/secp256k1.h include/secp256k1_preallocated.h include/secp256k1_ecdh.h \
    include/secp256k1_extrakeys.h include/secp256k1_schnorrsig.h
  ls src/*.h | grep -Ev 'unit_test|testrand|testutil|tests_|bench|compute_table|scalar_low'
  ls src/secp256k1.c src/precomputed_ecmult.c src/precomputed_ecmult_gen.c
  ls src/modules/ecdh/main_impl.h src/modules/extrakeys/main_impl.h src/modules/schnorrsig/main_impl.h
} | tar cf - -T - | tar xf - -C "$target"
echo "vendored $TAG ($COMMIT)"

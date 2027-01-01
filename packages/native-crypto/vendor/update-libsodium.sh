#!/bin/sh
# Refreshes vendor/libsodium from the pinned upstream release, with only the files that ristretto255 needs.
# Git object ids are content hashes, so matching COMMIT proves the files are the ones that were tagged.
set -eu

TAG=1.0.22-RELEASE
COMMIT=77e1ce5d6dee871c49ef211222ba18ef0c486bda

target="$(cd "$(dirname "$0")" && pwd)/libsodium"
checkout="$(mktemp -d)"
trap 'rm -rf "$checkout"' EXIT

git -c advice.detachedHead=false clone -q --depth 1 --branch "$TAG" \
  https://github.com/jedisct1/libsodium.git "$checkout"
actual="$(git -C "$checkout" rev-parse HEAD)"
if [ "$actual" != "$COMMIT" ]; then
  echo "$TAG is $actual, expected $COMMIT" >&2
  exit 1
fi

rm -rf "$target"
mkdir -p "$target"
cd "$checkout"
source=src/libsodium
include="$source/include/sodium"
{
  echo LICENSE
  ls "$source/crypto_core/ed25519/core_ed25519.c" "$source/crypto_core/ed25519/core_ristretto255.c" \
    "$source/crypto_core/ed25519/ref10/ed25519_ref10.c" "$source"/crypto_core/ed25519/ref10/fe_*/*.h \
    "$source/crypto_scalarmult/ristretto255/ref10/scalarmult_ristretto255_ref10.c" \
    "$source/sodium/utils.c"
  ls "$include/core.h" "$include/export.h" "$include/randombytes.h" "$include/utils.h" \
    "$include/crypto_core_ed25519.h" "$include/crypto_core_ristretto255.h" \
    "$include/crypto_scalarmult_ed25519.h" "$include/crypto_scalarmult_ristretto255.h" \
    "$include/crypto_verify_32.h" "$include/private/common.h" "$include"/private/ed25519_ref10*.h
} | tar cf - -T - | tar xf - -C "$target"
echo "vendored $TAG ($COMMIT)"

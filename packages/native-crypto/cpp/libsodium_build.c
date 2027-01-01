// The part of the vendored library that ristretto255 needs, as one translation unit. These are the settings that its
// configure script finds for every 64-bit and 32-bit target of ours, which are all little-endian and use clang.
#define CONFIGURED 1
#define SODIUM_STATIC 1
#define NATIVE_LITTLE_ENDIAN 1
#define HAVE_WEAK_SYMBOLS 1
#define HAVE_INLINE_ASM 1
#ifdef __SIZEOF_INT128__
#define HAVE_TI_MODE 1
#endif

#include "../vendor/libsodium/src/libsodium/crypto_core/ed25519/core_ed25519.c"
#include "../vendor/libsodium/src/libsodium/crypto_core/ed25519/core_ristretto255.c"
#include "../vendor/libsodium/src/libsodium/crypto_core/ed25519/ref10/ed25519_ref10.c"
#include "../vendor/libsodium/src/libsodium/crypto_scalarmult/ristretto255/ref10/scalarmult_ristretto255_ref10.c"
#include "../vendor/libsodium/src/libsodium/sodium/utils.c"

// The two functions it calls in files that are not here.
void randombytes_buf(void *const bytes, const size_t length) { arc4random_buf(bytes, length); }
void sodium_misuse(void) { abort(); }

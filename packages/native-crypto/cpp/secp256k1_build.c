// The vendored library as one translation unit, with only the modules Vextr uses.
#define ENABLE_MODULE_ECDH 1
#define ENABLE_MODULE_EXTRAKEYS 1
#define ENABLE_MODULE_SCHNORRSIG 1

#include "../vendor/secp256k1/src/secp256k1.c"
#include "../vendor/secp256k1/src/precomputed_ecmult.c"
#include "../vendor/secp256k1/src/precomputed_ecmult_gen.c"

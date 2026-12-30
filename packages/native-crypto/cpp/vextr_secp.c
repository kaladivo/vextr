#include "vextr_secp.h"

#include <pthread.h>
#include <stdlib.h>
#include <string.h>

#include "../vendor/secp256k1/include/secp256k1.h"
#include "../vendor/secp256k1/include/secp256k1_ecdh.h"
#include "../vendor/secp256k1/include/secp256k1_extrakeys.h"
#include "../vendor/secp256k1/include/secp256k1_schnorrsig.h"

static const char SECRET_KEY_LENGTH[] = "secret key must be 32 bytes";
static const char PUBLIC_KEY_LENGTH[] = "public key must be 32 bytes";
static const char HASH_LENGTH[] = "hash must be 32 bytes";
static const char SIGNATURE_LENGTH[] = "signature must be 64 bytes";
static const char SECRET_KEY_INVALID[] = "secret key is not valid for secp256k1";
static const char PUBLIC_KEY_INVALID[] = "public key is not valid for secp256k1";
static const char SIGNING_FAILED[] = "signing failed";

void vextr_wipe(void *bytes, size_t length) {
  memset(bytes, 0, length);
  // Stops the compiler from dropping a memset whose result nothing reads.
  __asm__ __volatile__("" : : "r"(bytes) : "memory");
}

// libsecp256k1 aborts the process on an illegal argument by default. With this its functions return 0 instead.
static void ignore_illegal_argument(const char *message, void *data) {
  (void)message;
  (void)data;
}

static secp256k1_context *shared_context;

static void create_context(void) {
  uint8_t seed[32];
  arc4random_buf(seed, sizeof(seed));
  shared_context = secp256k1_context_create(SECP256K1_CONTEXT_NONE);
  secp256k1_context_set_illegal_callback(shared_context, ignore_illegal_argument, NULL);
  if (!secp256k1_context_randomize(shared_context, seed)) abort();
  vextr_wipe(seed, sizeof(seed));
}

static const secp256k1_context *context(void) {
  static pthread_once_t once = PTHREAD_ONCE_INIT;
  pthread_once(&once, create_context);
  return shared_context;
}

const char *vextr_secp_public_key(uint8_t public_key[32], const uint8_t *secret_key,
                                  size_t secret_key_length) {
  if (secret_key_length != 32) return SECRET_KEY_LENGTH;

  secp256k1_keypair keypair;
  secp256k1_xonly_pubkey point;
  int ok = secp256k1_keypair_create(context(), &keypair, secret_key) &&
           secp256k1_keypair_xonly_pub(context(), &point, NULL, &keypair) &&
           secp256k1_xonly_pubkey_serialize(context(), public_key, &point);
  vextr_wipe(&keypair, sizeof(keypair));
  return ok ? NULL : SECRET_KEY_INVALID;
}

const char *vextr_secp_sign(uint8_t signature[64], const uint8_t *hash, size_t hash_length,
                            const uint8_t *secret_key, size_t secret_key_length) {
  if (hash_length != 32) return HASH_LENGTH;
  if (secret_key_length != 32) return SECRET_KEY_LENGTH;

  secp256k1_keypair keypair;
  if (!secp256k1_keypair_create(context(), &keypair, secret_key)) {
    vextr_wipe(&keypair, sizeof(keypair));
    return SECRET_KEY_INVALID;
  }
  uint8_t randomness[32];
  arc4random_buf(randomness, sizeof(randomness));
  int ok = secp256k1_schnorrsig_sign32(context(), signature, hash, &keypair, randomness);
  vextr_wipe(&keypair, sizeof(keypair));
  vextr_wipe(randomness, sizeof(randomness));
  return ok ? NULL : SIGNING_FAILED;
}

const char *vextr_secp_verify(bool *valid, const uint8_t *signature, size_t signature_length,
                              const uint8_t *hash, size_t hash_length, const uint8_t *public_key,
                              size_t public_key_length) {
  if (signature_length != 64) return SIGNATURE_LENGTH;
  if (hash_length != 32) return HASH_LENGTH;
  if (public_key_length != 32) return PUBLIC_KEY_LENGTH;

  secp256k1_xonly_pubkey point;
  *valid = secp256k1_xonly_pubkey_parse(context(), &point, public_key) &&
           secp256k1_schnorrsig_verify(context(), signature, hash, hash_length, &point);
  return NULL;
}

static int copy_x(unsigned char *output, const unsigned char *x, const unsigned char *y,
                  void *data) {
  (void)y;
  (void)data;
  memcpy(output, x, 32);
  return 1;
}

const char *vextr_secp_shared_x(uint8_t shared_x[32], const uint8_t *secret_key,
                                size_t secret_key_length, const uint8_t *public_key,
                                size_t public_key_length) {
  if (secret_key_length != 32) return SECRET_KEY_LENGTH;
  if (public_key_length != 32) return PUBLIC_KEY_LENGTH;

  // An x-only key stands for the point with even y, which the 02 prefix selects.
  uint8_t compressed[33] = {0x02};
  memcpy(compressed + 1, public_key, 32);
  secp256k1_pubkey point;
  if (!secp256k1_ec_pubkey_parse(context(), &point, compressed, sizeof(compressed)))
    return PUBLIC_KEY_INVALID;
  if (!secp256k1_ecdh(context(), shared_x, &point, secret_key, copy_x, NULL))
    return SECRET_KEY_INVALID;
  return NULL;
}

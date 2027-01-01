#include "vextr_ristretto.h"

#include <string.h>

#include "crypto_core_ristretto255.h"
#include "crypto_scalarmult_ristretto255.h"
#include "vextr_secp.h"

enum { SIZE = 32, HASH_SIZE = 64 };

static const char HASH_LENGTH[] = "hash must be 64 bytes";
static const char ELEMENT_LENGTH[] = "element must be 32 bytes";
static const char BATCH_LENGTH[] = "batch size mismatch";
static const char ELEMENT_INVALID[] = "element or scalar is not valid for ristretto255";

// crypto_scalarmult_ristretto255 fails on a malformed element and when the product is the identity. The order of the
// group is prime, so that happens only for the identity itself and for a scalar of zero.

const char *vextr_ristretto_blind(uint8_t *blindings, const uint8_t *hashes, size_t length) {
  if (length % HASH_SIZE != 0) return HASH_LENGTH;

  int ok = 1;
  uint8_t element[SIZE];
  for (size_t i = 0; ok && i < length; i += HASH_SIZE) {
    uint8_t *blind = blindings + i;
    crypto_core_ristretto255_from_hash(element, hashes + i);
    crypto_core_ristretto255_scalar_random(blind);
    ok = crypto_scalarmult_ristretto255(blind + SIZE, blind, element) == 0;
  }
  vextr_wipe(element, sizeof(element));
  return ok ? NULL : ELEMENT_INVALID;
}

const char *vextr_ristretto_unblind(uint8_t *unblinded, const uint8_t *elements,
                                    size_t elements_length, const uint8_t *blinds,
                                    size_t blinds_length) {
  if (elements_length % SIZE != 0) return ELEMENT_LENGTH;
  if (elements_length != blinds_length) return BATCH_LENGTH;

  int ok = 1;
  uint8_t inverse[SIZE];
  for (size_t i = 0; ok && i < elements_length; i += SIZE) {
    ok = crypto_core_ristretto255_scalar_invert(inverse, blinds + i) == 0 &&
         crypto_scalarmult_ristretto255(unblinded + i, inverse, elements + i) == 0;
  }
  vextr_wipe(inverse, sizeof(inverse));
  return ok ? NULL : ELEMENT_INVALID;
}

const char *vextr_ristretto_weighted_sum(uint8_t sum[32], const uint8_t *elements,
                                         size_t elements_length, const uint8_t *weights,
                                         size_t weights_length) {
  if (elements_length % SIZE != 0) return ELEMENT_LENGTH;
  if (elements_length != weights_length) return BATCH_LENGTH;

  // All zeros is the encoding of the identity.
  memset(sum, 0, SIZE);
  for (size_t i = 0; i < elements_length; i += SIZE) {
    uint8_t product[SIZE];
    if (crypto_scalarmult_ristretto255(product, weights + i, elements + i) != 0 ||
        crypto_core_ristretto255_add(sum, sum, product) != 0)
      return ELEMENT_INVALID;
  }
  return NULL;
}

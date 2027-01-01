#pragma once

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// Each function returns NULL on success, or a static message saying what was wrong with the input.
// Elements and scalars are 32 bytes, one after another. All lengths are in bytes and checked before anything is read.

// Turns each 64-byte hash into an element. Writes 64 bytes for it: a new random scalar, then the element times it.
const char *vextr_ristretto_blind(uint8_t *blindings, const uint8_t *hashes, size_t length);

// Multiplies each element by the inverse of its blind, in constant time.
const char *vextr_ristretto_unblind(uint8_t *unblinded, const uint8_t *elements,
                                    size_t elements_length, const uint8_t *blinds,
                                    size_t blinds_length);

// The sum of each element times its weight.
const char *vextr_ristretto_weighted_sum(uint8_t sum[32], const uint8_t *elements,
                                         size_t elements_length, const uint8_t *weights,
                                         size_t weights_length);

#ifdef __cplusplus
}
#endif

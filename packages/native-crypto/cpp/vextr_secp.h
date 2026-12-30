#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// Each function returns NULL on success, or a static message saying what was wrong with the input.
// Lengths are checked before any input byte is read.

const char *vextr_secp_public_key(uint8_t public_key[32], const uint8_t *secret_key,
                                  size_t secret_key_length);

const char *vextr_secp_sign(uint8_t signature[64], const uint8_t *hash, size_t hash_length,
                            const uint8_t *secret_key, size_t secret_key_length);

const char *vextr_secp_verify(bool *valid, const uint8_t *signature, size_t signature_length,
                              const uint8_t *hash, size_t hash_length, const uint8_t *public_key,
                              size_t public_key_length);

const char *vextr_secp_shared_x(uint8_t shared_x[32], const uint8_t *secret_key,
                                size_t secret_key_length, const uint8_t *public_key,
                                size_t public_key_length);

void vextr_wipe(void *bytes, size_t length);

#ifdef __cplusplus
}
#endif

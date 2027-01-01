#include <jni.h>
#include <stdlib.h>

#include "../../../../cpp/vextr_ristretto.h"
#include "../../../../cpp/vextr_secp.h"

#define SECP(name) Java_app_vextr_nativecrypto_Secp_##name
#define RISTRETTO(name) Java_app_vextr_nativecrypto_Ristretto_##name

typedef struct {
  uint8_t bytes[64];
  size_t length;
} Input;

// Longer arrays keep their real length, so the length check in vextr_secp.c rejects them before reading.
static Input read_input(JNIEnv *env, jbyteArray array) {
  Input input = {.length = (size_t)(*env)->GetArrayLength(env, array)};
  if (input.length <= sizeof(input.bytes))
    (*env)->GetByteArrayRegion(env, array, 0, (jsize)input.length, (jbyte *)input.bytes);
  return input;
}

static bool throw_if(JNIEnv *env, const char *error) {
  if (error == NULL) return false;
  jclass type = (*env)->FindClass(env, "java/lang/IllegalArgumentException");
  if (type != NULL) (*env)->ThrowNew(env, type, error);
  return true;
}

static jbyteArray new_bytes(JNIEnv *env, const uint8_t *bytes, jsize length) {
  jbyteArray array = (*env)->NewByteArray(env, length);
  if (array != NULL) (*env)->SetByteArrayRegion(env, array, 0, length, (const jbyte *)bytes);
  return array;
}

JNIEXPORT jbyteArray JNICALL SECP(publicKey)(JNIEnv *env, jobject self, jbyteArray secret_key) {
  (void)self;
  Input sk = read_input(env, secret_key);
  uint8_t public_key[32];
  const char *error = vextr_secp_public_key(public_key, sk.bytes, sk.length);
  vextr_wipe(&sk, sizeof(sk));
  return throw_if(env, error) ? NULL : new_bytes(env, public_key, sizeof(public_key));
}

JNIEXPORT jbyteArray JNICALL SECP(sign)(JNIEnv *env, jobject self, jbyteArray hash,
                                        jbyteArray secret_key) {
  (void)self;
  Input message = read_input(env, hash);
  Input sk = read_input(env, secret_key);
  uint8_t signature[64];
  const char *error =
      vextr_secp_sign(signature, message.bytes, message.length, sk.bytes, sk.length);
  vextr_wipe(&sk, sizeof(sk));
  return throw_if(env, error) ? NULL : new_bytes(env, signature, sizeof(signature));
}

JNIEXPORT jboolean JNICALL SECP(verify)(JNIEnv *env, jobject self, jbyteArray signature,
                                        jbyteArray hash, jbyteArray public_key) {
  (void)self;
  Input sig = read_input(env, signature);
  Input message = read_input(env, hash);
  Input pk = read_input(env, public_key);
  bool valid = false;
  throw_if(env, vextr_secp_verify(&valid, sig.bytes, sig.length, message.bytes, message.length,
                                  pk.bytes, pk.length));
  return valid;
}

JNIEXPORT jbyteArray JNICALL SECP(sharedX)(JNIEnv *env, jobject self, jbyteArray secret_key,
                                           jbyteArray public_key) {
  (void)self;
  Input sk = read_input(env, secret_key);
  Input pk = read_input(env, public_key);
  uint8_t shared_x[32];
  const char *error = vextr_secp_shared_x(shared_x, sk.bytes, sk.length, pk.bytes, pk.length);
  vextr_wipe(&sk, sizeof(sk));
  jbyteArray result = throw_if(env, error) ? NULL : new_bytes(env, shared_x, sizeof(shared_x));
  vextr_wipe(shared_x, sizeof(shared_x));
  return result;
}

typedef struct {
  uint8_t *bytes;
  size_t length;
} Batch;

static Batch new_batch(size_t length) {
  Batch batch = {.bytes = malloc(length + 1), .length = length};
  if (batch.bytes == NULL) abort();
  return batch;
}

static Batch read_batch(JNIEnv *env, jbyteArray array) {
  Batch batch = new_batch((size_t)(*env)->GetArrayLength(env, array));
  (*env)->GetByteArrayRegion(env, array, 0, (jsize)batch.length, (jbyte *)batch.bytes);
  return batch;
}

static void wipe_and_free(Batch batch) {
  vextr_wipe(batch.bytes, batch.length);
  free(batch.bytes);
}

static jbyteArray finish(JNIEnv *env, const char *error, Batch output) {
  jbyteArray result =
      throw_if(env, error) ? NULL : new_bytes(env, output.bytes, (jsize)output.length);
  wipe_and_free(output);
  return result;
}

JNIEXPORT jbyteArray JNICALL RISTRETTO(blind)(JNIEnv *env, jobject self, jbyteArray hashes) {
  (void)self;
  Batch input = read_batch(env, hashes);
  Batch blindings = new_batch(input.length);
  const char *error = vextr_ristretto_blind(blindings.bytes, input.bytes, input.length);
  wipe_and_free(input);
  return finish(env, error, blindings);
}

JNIEXPORT jbyteArray JNICALL RISTRETTO(unblind)(JNIEnv *env, jobject self, jbyteArray elements,
                                                jbyteArray blinds) {
  (void)self;
  Batch input = read_batch(env, elements);
  Batch scalars = read_batch(env, blinds);
  Batch unblinded = new_batch(input.length);
  const char *error = vextr_ristretto_unblind(unblinded.bytes, input.bytes, input.length,
                                              scalars.bytes, scalars.length);
  wipe_and_free(input);
  wipe_and_free(scalars);
  return finish(env, error, unblinded);
}

JNIEXPORT jbyteArray JNICALL RISTRETTO(weightedSum)(JNIEnv *env, jobject self, jbyteArray elements,
                                                    jbyteArray weights) {
  (void)self;
  Batch input = read_batch(env, elements);
  Batch scalars = read_batch(env, weights);
  Batch sum = new_batch(32);
  const char *error = vextr_ristretto_weighted_sum(sum.bytes, input.bytes, input.length,
                                                   scalars.bytes, scalars.length);
  wipe_and_free(input);
  wipe_and_free(scalars);
  return finish(env, error, sum);
}

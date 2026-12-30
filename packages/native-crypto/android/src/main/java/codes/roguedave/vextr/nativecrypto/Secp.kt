package codes.roguedave.vextr.nativecrypto

/** Implemented in src/main/cpp/jni.c. Every function throws IllegalArgumentException on bad input. */
internal object Secp {
  init {
    System.loadLibrary("vextr_crypto")
  }

  external fun publicKey(secretKey: ByteArray): ByteArray
  external fun sign(hash: ByteArray, secretKey: ByteArray): ByteArray
  external fun verify(signature: ByteArray, hash: ByteArray, publicKey: ByteArray): Boolean
  external fun sharedX(secretKey: ByteArray, publicKey: ByteArray): ByteArray
}

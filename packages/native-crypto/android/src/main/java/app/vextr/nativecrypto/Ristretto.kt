package app.vextr.nativecrypto

/** Implemented in src/main/cpp/jni.c. Every function throws IllegalArgumentException on bad input. */
internal object Ristretto {
  init {
    System.loadLibrary("vextr_crypto")
  }

  external fun blind(hashes: ByteArray): ByteArray
  external fun unblind(elements: ByteArray, blinds: ByteArray): ByteArray
  external fun weightedSum(elements: ByteArray, weights: ByteArray): ByteArray
}

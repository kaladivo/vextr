package codes.roguedave.vextr.nativecrypto

import expo.modules.kotlin.exception.CodedException
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

private const val TAG_BYTES = 16

/** AES-256-GCM with the 16-byte tag appended to the ciphertext. */
internal object AesGcm {
  fun encrypt(plaintext: ByteArray, key: ByteArray, nonce: ByteArray): ByteArray =
    cipher(Cipher.ENCRYPT_MODE, key, nonce).doFinal(plaintext)

  fun decrypt(ciphertext: ByteArray, key: ByteArray, nonce: ByteArray): ByteArray {
    val cipher = cipher(Cipher.DECRYPT_MODE, key, nonce)
    if (ciphertext.size < TAG_BYTES) throw CryptoException("ciphertext must be at least 16 bytes")
    try {
      return cipher.doFinal(ciphertext)
    } catch (_: AEADBadTagException) {
      throw CryptoException("decryption failed: wrong key or nonce, or the data was changed")
    }
  }

  private fun cipher(mode: Int, key: ByteArray, nonce: ByteArray): Cipher {
    if (key.size != 32) throw CryptoException("key must be 32 bytes")
    if (nonce.size != 12) throw CryptoException("nonce must be 12 bytes")
    return Cipher.getInstance("AES/GCM/NoPadding").apply {
      init(mode, SecretKeySpec(key, "AES"), GCMParameterSpec(TAG_BYTES * 8, nonce))
    }
  }
}

internal class CryptoException(message: String) : CodedException(message)

package app.vextr.nativecrypto

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.MessageDigest

// Expo copies each Uint8Array into a ByteArray on the JS thread before a function body runs,
// so the async functions never touch JS memory and these copies are ours to wipe.
class NativeCryptoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VextrNativeCrypto")

    Function("secpPublicKey") { secretKey: ByteArray ->
      secretKey.useAndWipe { Secp.publicKey(secretKey) }
    }
    Function("schnorrSign") { hash: ByteArray, secretKey: ByteArray ->
      secretKey.useAndWipe { Secp.sign(hash, secretKey) }
    }
    Function("schnorrVerify") { signature: ByteArray, hash: ByteArray, publicKey: ByteArray ->
      Secp.verify(signature, hash, publicKey)
    }
    Function("sharedX") { secretKey: ByteArray, publicKey: ByteArray ->
      secretKey.useAndWipe { Secp.sharedX(secretKey, publicKey) }
    }

    AsyncFunction("ristrettoBlind") { hashes: ByteArray ->
      hashes.useAndWipe { Ristretto.blind(hashes) }
    }
    AsyncFunction("ristrettoUnblind") { elements: ByteArray, blinds: ByteArray ->
      blinds.useAndWipe { Ristretto.unblind(elements, blinds) }
    }
    AsyncFunction("ristrettoWeightedSum") { elements: ByteArray, weights: ByteArray ->
      Ristretto.weightedSum(elements, weights)
    }

    AsyncFunction("aesGcmEncrypt") { plaintext: ByteArray, key: ByteArray, nonce: ByteArray ->
      key.useAndWipe { AesGcm.encrypt(plaintext, key, nonce) }
    }
    AsyncFunction("aesGcmDecrypt") { ciphertext: ByteArray, key: ByteArray, nonce: ByteArray ->
      key.useAndWipe { AesGcm.decrypt(ciphertext, key, nonce) }
    }
    AsyncFunction("sha256") { data: ByteArray ->
      MessageDigest.getInstance("SHA-256").digest(data)
    }
  }
}

private inline fun <T> ByteArray.useAndWipe(block: () -> T): T =
  try {
    block()
  } finally {
    fill(0)
  }

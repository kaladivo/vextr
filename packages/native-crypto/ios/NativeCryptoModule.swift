import CryptoKit
import ExpoModulesCore

private let tagBytes = 16

public final class NativeCryptoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VextrNativeCrypto")

    // The synchronous functions read the JS memory in place, so there is no copy of a secret to wipe here.
    Function("secpPublicKey") { (secretKey: Uint8Array) throws -> Data in
      try bytes(32) { vextr_secp_public_key($0, secretKey.bytes, secretKey.byteLength) }
    }
    Function("schnorrSign") { (hash: Uint8Array, secretKey: Uint8Array) throws -> Data in
      try bytes(64) {
        vextr_secp_sign($0, hash.bytes, hash.byteLength, secretKey.bytes, secretKey.byteLength)
      }
    }
    Function("schnorrVerify") {
      (signature: Uint8Array, hash: Uint8Array, publicKey: Uint8Array) throws -> Bool in
      var valid = false
      try check(
        vextr_secp_verify(
          &valid, signature.bytes, signature.byteLength, hash.bytes, hash.byteLength,
          publicKey.bytes, publicKey.byteLength))
      return valid
    }
    Function("sharedX") { (secretKey: Uint8Array, publicKey: Uint8Array) throws -> Data in
      try bytes(32) {
        vextr_secp_shared_x(
          $0, secretKey.bytes, secretKey.byteLength, publicKey.bytes, publicKey.byteLength)
      }
    }

    // `Data` arguments are copied on the JS thread, so the bodies below may run on any thread.
    AsyncFunction("ristrettoBlind") { (hashes: Data) throws -> Data in
      defer { wipe(hashes) }
      return try hashes.withBytes { hashBytes in
        try bytes(hashes.count) { vextr_ristretto_blind($0, hashBytes, hashes.count) }
      }
    }
    AsyncFunction("ristrettoUnblind") { (elements: Data, blinds: Data) throws -> Data in
      defer { wipe(blinds) }
      return try elements.withBytes { elementBytes in
        try blinds.withBytes { blindBytes in
          try bytes(elements.count) {
            vextr_ristretto_unblind($0, elementBytes, elements.count, blindBytes, blinds.count)
          }
        }
      }
    }
    AsyncFunction("ristrettoWeightedSum") { (elements: Data, weights: Data) throws -> Data in
      try elements.withBytes { elementBytes in
        try weights.withBytes { weightBytes in
          try bytes(32) {
            vextr_ristretto_weighted_sum(
              $0, elementBytes, elements.count, weightBytes, weights.count)
          }
        }
      }
    }
    AsyncFunction("aesGcmEncrypt") { (plaintext: Data, key: Data, nonce: Data) throws -> Data in
      defer { wipe(key) }
      let (gcmKey, gcmNonce) = try parameters(key: key, nonce: nonce)
      let box = try AES.GCM.seal(plaintext, using: gcmKey, nonce: gcmNonce)
      return box.ciphertext + box.tag
    }
    AsyncFunction("aesGcmDecrypt") { (ciphertext: Data, key: Data, nonce: Data) throws -> Data in
      defer { wipe(key) }
      let (gcmKey, gcmNonce) = try parameters(key: key, nonce: nonce)
      guard ciphertext.count >= tagBytes else {
        throw CryptoException("ciphertext must be at least 16 bytes")
      }
      let box = try AES.GCM.SealedBox(
        nonce: gcmNonce, ciphertext: ciphertext.dropLast(tagBytes), tag: ciphertext.suffix(tagBytes))
      do {
        return try AES.GCM.open(box, using: gcmKey)
      } catch {
        throw CryptoException("decryption failed: wrong key or nonce, or the data was changed")
      }
    }
    AsyncFunction("sha256") { (data: Data) -> Data in
      Data(SHA256.hash(data: data))
    }
  }
}

private final class CryptoException: GenericException<String>, @unchecked Sendable {
  override var reason: String { param }
}

extension Uint8Array {
  fileprivate var bytes: UnsafePointer<UInt8> {
    UnsafePointer(rawPointer.assumingMemoryBound(to: UInt8.self))
  }
}

extension Data {
  fileprivate func withBytes<T>(_ body: (UnsafePointer<UInt8>?) throws -> T) rethrows -> T {
    try withUnsafeBytes { try body($0.bindMemory(to: UInt8.self).baseAddress) }
  }
}

private func check(_ error: UnsafePointer<CChar>?) throws {
  if let error { throw CryptoException(String(cString: error)) }
}

private func bytes(
  _ count: Int, _ fill: (UnsafeMutablePointer<UInt8>) -> UnsafePointer<CChar>?
) throws -> Data {
  var output = [UInt8](repeating: 0, count: count)
  defer { vextr_wipe(&output, count) }
  try check(output.withUnsafeMutableBufferPointer { fill($0.baseAddress!) })
  return Data(output)
}

private func parameters(key: Data, nonce: Data) throws -> (SymmetricKey, AES.GCM.Nonce) {
  guard key.count == 32 else { throw CryptoException("key must be 32 bytes") }
  guard nonce.count == 12 else { throw CryptoException("nonce must be 12 bytes") }
  return (SymmetricKey(data: key), try AES.GCM.Nonce(data: nonce))
}

// Writes through to the storage Expo allocated for this argument. Mutating a `var` copy would wipe the copy only.
private func wipe(_ secret: Data) {
  secret.withUnsafeBytes { bytes in
    guard let start = bytes.baseAddress else { return }
    vextr_wipe(UnsafeMutableRawPointer(mutating: start), bytes.count)
  }
}

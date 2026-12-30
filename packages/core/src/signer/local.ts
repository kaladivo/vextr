import { signEvent } from "../event";
import { conversationKey, nip44Decrypt, nip44Encrypt } from "../nip44";
import { parsed } from "../parse";
import { keyPair, type Hex, type KeyPair, type Secp } from "../secp";
import { SignerError, type Signer } from "./signer";

/** For an imported secret key, and for the keys of this account where a function asks for a signer. */
export function createLocalSigner(secp: Secp, secretKey: Uint8Array): Signer {
  // A copy, because `close` wipes it.
  const own = keyPair(secp, secretKey.slice());
  let closed = false;

  async function withKey<T>(run: (key: KeyPair) => T): Promise<T> {
    if (closed) throw new SignerError("closed", "The signer is closed");
    const result = parsed(() => run(own));
    if (result === null) throw new SignerError("invalid", "The key or the text is not valid");
    return result;
  }

  const shared = (key: KeyPair, peer: Hex) => conversationKey(secp, key, peer);
  return {
    publicKey: own.pk,
    signEvent: (template) => withKey((key) => signEvent(secp, template, key)),
    nip44Encrypt: (peer, plaintext) => withKey((key) => nip44Encrypt(plaintext, shared(key, peer))),
    nip44Decrypt: (peer, payload) => withKey((key) => nip44Decrypt(payload, shared(key, peer))),
    close() {
      closed = true;
      own.sk.fill(0);
    },
  };
}

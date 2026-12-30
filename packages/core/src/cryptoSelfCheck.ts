import {
  finalizeEvent,
  generateSecretKey,
  getPublicKey,
  nip44,
  verifyEvent,
} from "nostr-tools";

/** Signs, verifies, encrypts and decrypts with throwaway keys; throws when the runtime lacks a global the protocol needs. */
export const runCryptoSelfCheck = (): void => {
  const aliceSecret = generateSecretKey();
  const bobSecret = generateSecretKey();
  const text = "příliš žluťoučký ₿ 🧡";

  const event = finalizeEvent(
    { kind: 1, created_at: 1_700_000_000, tags: [], content: text },
    aliceSecret,
  );
  // A JSON copy drops the "already verified" mark finalizeEvent leaves on the event.
  if (!verifyEvent(JSON.parse(JSON.stringify(event))))
    throw new Error("Signature does not verify");

  const sealed = nip44.encrypt(
    text,
    nip44.getConversationKey(aliceSecret, getPublicKey(bobSecret)),
  );
  const opened = nip44.decrypt(
    sealed,
    nip44.getConversationKey(bobSecret, getPublicKey(aliceSecret)),
  );
  if (opened !== text) throw new Error("NIP-44 round trip changed the text");
};

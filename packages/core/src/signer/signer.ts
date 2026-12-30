import { eventId, parseEvent, verifyEvent, type EventTemplate, type NostrEvent } from "../event";
import type { Hex, Secp } from "../secp";

/**
 * Holds the user's nostr identity `N`. Every implementation works through this interface:
 * - `createLocalSigner`: an imported secret key
 * - `connectBunker`, `startNostrConnect`, `resumeNip46`: a remote signer (NIP-46)
 * - `connectExtension`: a browser extension (NIP-07)
 * - NIP-55 (Android signer apps): not written yet, see `nip55.md` beside this file.
 */
export type Signer = {
  readonly publicKey: Hex;
  signEvent(template: EventTemplate): Promise<NostrEvent>;
  nip44Encrypt(peer: Hex, plaintext: string): Promise<string>;
  nip44Decrypt(peer: Hex, payload: string): Promise<string>;
  /** Forgets keys and ends connections. Later calls fail. */
  close(): void;
};

export type SignerErrorCode =
  /** The user or the signer said no. */
  | "refused"
  | "timeout"
  | "unreachable"
  | "closed"
  /** The signer lacks a function we need. */
  | "unsupported"
  /** The signer answered with something wrong, or the input cannot be encrypted or decrypted. */
  | "invalid";

export class SignerError extends Error {
  override name = "SignerError";
  constructor(
    readonly code: SignerErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** A signer is another program. Its event must be exactly what we asked for. */
export function checkSigned(secp: Secp, template: EventTemplate, publicKey: Hex, answer: unknown): NostrEvent {
  const event = parseEvent(answer);
  if (!event || event.id !== eventId({ ...template, pubkey: publicKey }) || !verifyEvent(secp, event)) {
    throw new SignerError("invalid", "The signer returned a different event");
  }
  return event;
}

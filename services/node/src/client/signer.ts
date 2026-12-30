import { publicKeyOf, signEvent, type EventTemplate, type NostrEvent } from "../shared/nostrEvent";

/** A local key, or a wrapper around NIP-07, NIP-46 or NIP-55. */
export interface Signer {
  pubkey: string;
  signEvent(template: EventTemplate): Promise<NostrEvent>;
}

export const secretKeySigner = (secretKey: Uint8Array): Signer => ({
  pubkey: publicKeyOf(secretKey),
  signEvent: async (template) => signEvent(template, secretKey),
});

export const now = (): number => Math.floor(Date.now() / 1000);

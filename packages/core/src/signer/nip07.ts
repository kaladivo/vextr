import type { NostrEvent } from "../event";
import { parsed, readHex, readText } from "../parse";
import type { Secp } from "../secp";
import { checkSigned, SignerError, type Signer } from "./signer";

type Extension = {
  getPublicKey(): Promise<unknown>;
  signEvent(event: { kind: number; created_at: number; tags: string[][]; content: string }): Promise<unknown>;
  readonly nip44: {
    encrypt(peer: string, plaintext: string): Promise<unknown>;
    decrypt(peer: string, payload: string): Promise<unknown>;
  };
};

const MAX_TEXT = 400_000;
/** As long as a signer app gets. */
const ANSWER_TIMEOUT = 60_000;

const text = (value: unknown) => readText(value, "extension answer", MAX_TEXT);

function hasFunctions(value: unknown, names: readonly string[]): boolean {
  return typeof value === "object" && value !== null && names.every((name) => typeof Reflect.get(value, name) === "function");
}

function isExtension(value: unknown): value is Extension {
  return (
    typeof value === "object" &&
    hasFunctions(value, ["getPublicKey", "signEvent"]) &&
    hasFunctions(Reflect.get(value ?? {}, "nip44"), ["encrypt", "decrypt"])
  );
}

export function hasExtension(): boolean {
  return hasFunctions(Reflect.get(globalThis, "nostr"), ["getPublicKey"]);
}

/** Uses `window.nostr`. The extension asks the user itself. */
export async function connectExtension(secp: Secp, timeoutMs = ANSWER_TIMEOUT): Promise<Signer> {
  const found: unknown = Reflect.get(globalThis, "nostr");
  if (!hasExtension()) throw new SignerError("unreachable", "No nostr extension found");
  if (!isExtension(found)) throw new SignerError("unsupported", "This extension cannot encrypt (NIP-44)");
  const extension = found;
  let closed = false;

  function inTime(answer: Promise<unknown>): Promise<unknown> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new SignerError("timeout", "The extension did not answer")), timeoutMs);
    });
    return Promise.race([answer, late]).finally(() => clearTimeout(timer));
  }

  async function call<T>(run: () => Promise<unknown>, read: (value: unknown) => T): Promise<T> {
    if (closed) throw new SignerError("closed", "The signer is closed");
    const answer = await inTime(run()).catch((error: unknown) => {
      throw error instanceof SignerError ? error : new SignerError("refused", "The extension refused");
    });
    const value = parsed(() => read(answer));
    if (value === null) throw new SignerError("invalid", "The extension returned something unexpected");
    return value;
  }

  const publicKey = await call(() => extension.getPublicKey(), (value) => readHex(value, "public key"));
  return {
    publicKey,
    signEvent({ kind, created_at, tags, content }) {
      const template = { kind, created_at, tags: tags.map((tag) => [...tag]), content };
      return call<NostrEvent>(
        () => extension.signEvent(template),
        // The user may have switched the account in the extension. Then the author differs and this fails.
        (value) => checkSigned(secp, template, publicKey, value),
      );
    },
    nip44Encrypt: (peer, plaintext) => call(() => extension.nip44.encrypt(peer, plaintext), text),
    nip44Decrypt: (peer, payload) => call(() => extension.nip44.decrypt(peer, payload), text),
    close() {
      closed = true;
    },
  };
}

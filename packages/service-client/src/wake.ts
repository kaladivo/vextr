import { gcm } from "@noble/ciphers/aes.js";
import { p256 } from "@noble/curves/nist.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { resolveAddress, type ServerAddress } from "./address";
import { expectOk, retryWhenBusy } from "./http";
import type { Signer } from "./signer";
import { toBase64 } from "./wire/encoding";
import { authorizationHeader } from "./wire/nostrEvent";
import { KIND_HTTP_AUTH, type VapidResponse, type Wake } from "./wire/protocol";

/** Base64url, as UnifiedPush and `PushSubscription.toJSON().keys` give them. */
export interface PushKeys {
  readonly p256dh: string;
  readonly auth: string;
}

/** Short, because a phone that was woken waits for it, and it can also ask later. */
const ANSWER_TIMEOUT_MS = 5000;
const RECORD_SIZE = Uint8Array.of(0, 0, 16, 0);
const LAST_RECORD = Uint8Array.of(2);

/**
 * Web Push encryption (RFC 8291). The receiver writes the letter to itself, so the servers that pass
 * it on cannot read it. The same letter can be posted again and again. Only a test passes `secret` and `salt`.
 */
export function sealLetter(
  text: string,
  keys: PushKeys,
  secret = p256.utils.randomSecretKey(),
  salt = randomBytes(16),
): Uint8Array {
  const receiver = fromBase64Url(keys.p256dh);
  const sender = p256.getPublicKey(secret, false);
  const shared = p256.getSharedSecret(secret, receiver).slice(1);
  const info = concatBytes(utf8ToBytes("WebPush: info\0"), receiver, sender);
  const input = hkdf(sha256, shared, fromBase64Url(keys.auth), info, 32);
  const key = hkdf(sha256, input, salt, utf8ToBytes("Content-Encoding: aes128gcm\0"), 16);
  const nonce = hkdf(sha256, input, salt, utf8ToBytes("Content-Encoding: nonce\0"), 12);
  const sealed = gcm(key, nonce).encrypt(concatBytes(utf8ToBytes(text), LAST_RECORD));
  return concatBytes(salt, RECORD_SIZE, Uint8Array.of(sender.length), sender, sealed);
}

const fromBase64Url = (text: string): Uint8Array =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));

/** The `applicationServerKey` for a browser. After it changed, the browser has to subscribe again. */
export async function fetchVapidKey(address: ServerAddress): Promise<string> {
  const { domain, baseUrl, fetch } = resolveAddress(address);
  const signal = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
  const response = await expectOk(domain, await fetch(`${baseUrl}/v1/vapid`, { signal }));
  return ((await response.json()) as VapidResponse).public_key;
}

/**
 * Asks for `letter` at `url` whenever something arrives for the key of `signer`, and once more when `isNow`. Null ends that.
 * `now` is the time of a server, because the clock of this device may be wrong.
 */
export async function registerWake(
  address: ServerAddress,
  { url, letter, isNow }: { readonly url: string; readonly letter: Uint8Array | null; readonly isNow?: boolean },
  signer: Signer,
  now: number,
): Promise<void> {
  const { domain, baseUrl, fetch } = resolveAddress(address);
  const body = JSON.stringify({ url, letter: letter && toBase64(letter), now: isNow } satisfies Wake);
  const event = await signer.signEvent({
    kind: KIND_HTTP_AUTH,
    created_at: now,
    tags: [
      ["u", `https://${domain}/v1/wakes`],
      ["method", "POST"],
      ["payload", bytesToHex(sha256(utf8ToBytes(body)))],
    ],
    content: "",
  });
  const headers = { "Content-Type": "application/json", Authorization: authorizationHeader(event) };
  await retryWhenBusy(async () => {
    const signal = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
    await expectOk(domain, await fetch(`${baseUrl}/v1/wakes`, { method: "POST", headers, body, signal }));
  });
}

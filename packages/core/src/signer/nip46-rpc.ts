import { KIND } from "../kinds";
import { cleanText } from "../net/message";
import type { Pool } from "../net/pool";
import type { RelayUrl } from "../net/url";
import { bytesToHex, randomBytes, type Hex, type KeyPair, type Secp } from "../secp";
import { MINUTE, unixNow } from "../time";
import { createDeadline } from "./deadline";
import { readResponse, requestEvent, type Response } from "./nip46-message";
import { SignerError } from "./signer";

export type RpcOptions = {
  readonly secp: Secp;
  readonly pool: Pool;
  readonly client: KeyPair;
  readonly signer: Hex;
  readonly relays: readonly RelayUrl[];
  /** Opens a page where the user confirms the request. Without it such requests fail. */
  readonly onAuthUrl?: (url: string) => void;
};

export type Rpc = {
  request(method: string, params: readonly string[], timeoutMs?: number): Promise<string>;
  useRelays(relays: readonly RelayUrl[]): void;
  close(): void;
};

type Pending = { settle(answer: string | SignerError): void; extend(): void; shownUrl?: string };

/** The user has to find the signer app and confirm. */
const ANSWER_TIMEOUT = 60_000;
const AUTH_TIMEOUT = 300_000;
/** The subscription outlives the last request by this much, so that a series of calls uses one connection. */
const LINGER = 30_000;
/** A dead relay never gets as far as listening. Sending then finds out. */
const LISTEN_TIMEOUT = 5_000;
/** Allows for signers whose clock is late, and for answers that came while the app was in the background. */
export const SIGNER_OVERLAP = 10 * MINUTE;

export function createRpc({ secp, pool, client, signer, onAuthUrl, ...options }: RpcOptions): Rpc {
  const pending = new Map<string, Pending>();
  let relays = options.relays;
  let closed = false;
  let stop: (() => void) | undefined;
  let ready: Promise<void> = Promise.resolve();
  let linger: ReturnType<typeof setTimeout> | undefined;

  function listen(): Promise<void> {
    clearTimeout(linger);
    if (stop) return ready;
    ready = new Promise((resolve) => {
      stop = pool.subscribe({
        lane: "signer",
        requests: relays.map((relay) => ({
          relay,
          filter: { kinds: [KIND.remoteSigning], authors: [signer], "#p": [client.pk], since: unixNow() - SIGNER_OVERLAP },
        })),
        overlap: SIGNER_OVERLAP,
        onEvent(event) {
          const response = readResponse(secp, client, event);
          if (response) answer(response);
        },
        onSynced: () => resolve(),
      });
    });
    return ready;
  }

  function unlisten() {
    clearTimeout(linger);
    stop?.();
    stop = undefined;
  }

  function answer({ id, result, error }: Response) {
    const request = pending.get(id);
    if (!request) return;
    if (result !== "auth_url") {
      return request.settle(error ? new SignerError("refused", cleanText(error)) : result);
    }
    if (!onAuthUrl || !/^https:\/\//i.test(error)) {
      return request.settle(new SignerError("unsupported", "The signer wants a confirmation we cannot show"));
    }
    if (request.shownUrl === error) return;
    request.shownUrl = error;
    request.extend();
    onAuthUrl(error);
  }

  async function send(id: string, method: string, params: readonly string[], fail: (error: SignerError) => void) {
    // Answers are not stored by most relays, so listening comes first.
    await Promise.race([listen(), new Promise((resolve) => setTimeout(resolve, LISTEN_TIMEOUT))]);
    if (!pending.has(id)) return;
    const event = requestEvent(secp, client, signer, { id, method, params });
    const results = await Promise.all(pool.publish(relays, event, { lane: "signer", urgent: true }));
    if (results.some(({ status }) => status === "accepted")) return;
    fail(new SignerError("unreachable", `The signer's relays did not take the request: ${results[0]?.reason ?? ""}`));
  }

  return {
    request(method, params, timeoutMs = ANSWER_TIMEOUT) {
      if (closed) return Promise.reject(new SignerError("closed", "The signer is closed"));
      const id = bytesToHex(randomBytes(16));
      return new Promise((resolve, reject) => {
        const expire = () => settle(new SignerError("timeout", "The signer did not answer"));
        const deadline = createDeadline(pool, expire);
        function settle(result: string | SignerError) {
          if (!pending.delete(id)) return;
          deadline.clear();
          if (pending.size === 0) {
            clearTimeout(linger);
            linger = setTimeout(unlisten, LINGER);
          }
          if (typeof result === "string") resolve(result);
          else reject(result);
        }
        pending.set(id, { settle, extend: () => deadline.set(AUTH_TIMEOUT) });
        deadline.set(timeoutMs);
        send(id, method, params, settle).catch(() => settle(new SignerError("invalid", "The request cannot be sent")));
      });
    },
    useRelays(next) {
      if (closed) return;
      relays = next;
      unlisten();
      if (pending.size > 0) void listen();
    },
    close() {
      closed = true;
      for (const request of pending.values()) request.settle(new SignerError("closed", "The signer is closed"));
      unlisten();
    },
  };
}

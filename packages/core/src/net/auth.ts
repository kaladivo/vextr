import { signEvent, type NostrEvent } from "../event";
import { KIND } from "../kinds";
import type { KeyPair, Secp } from "../secp";
import { createTimer } from "./timer";
import { unixNow } from "../time";
import type { RelayUrl } from "./url";

const MAX_ATTEMPTS = 3;

export function authEvent(secp: Secp, relay: RelayUrl, challenge: string, key: KeyPair): NostrEvent {
  const tags = [["relay", relay], ["challenge", challenge]];
  return signEvent(secp, { kind: KIND.auth, created_at: unixNow(), tags, content: "" }, key);
}

/** NIP-42 for one socket and one key. strfry accepts only the first key a connection logs in with. */
export type Authenticator = {
  /** Logs in once a challenge is known, or answers true at once when that is done. Callers must limit their retries. */
  authenticate(done: (ok: boolean) => void): void;
  challenged(challenge: string): void;
  /** True when the message answered our login. */
  answered(id: string, accepted: boolean): boolean;
  isAuthenticated(): boolean;
  stop(): void;
};

export function createAuthenticator(
  answerTimeout: number,
  sign: (challenge: string) => NostrEvent,
  send: (event: NostrEvent) => void,
  /** The relay did not answer. That is no refusal, so the caller should connect again. */
  unanswered: () => void,
): Authenticator {
  let challenge: string | undefined;
  let sentId: string | undefined;
  let authenticated = false;
  let attempts = 0;
  let waiting: ((ok: boolean) => void)[] = [];
  const timer = createTimer(unanswered);

  function settle(ok: boolean) {
    timer.clear();
    sentId = undefined;
    authenticated = ok;
    const callbacks = waiting;
    waiting = [];
    for (const done of callbacks) done(ok);
  }

  function login() {
    if (challenge === undefined || sentId !== undefined || waiting.length === 0) return;
    if (attempts >= MAX_ATTEMPTS) return settle(false);
    attempts += 1;
    const event = sign(challenge);
    sentId = event.id;
    timer.set(answerTimeout);
    send(event);
  }

  return {
    authenticate(done) {
      if (authenticated) return done(true);
      waiting.push(done);
      if (waiting.length > 1) return;
      timer.set(answerTimeout);
      login();
    },
    challenged(next) {
      if (next === challenge) return;
      challenge = next;
      authenticated = false;
      login();
    },
    answered(id, accepted) {
      if (id !== sentId) return false;
      settle(accepted);
      return true;
    },
    isAuthenticated: () => authenticated,
    stop() {
      timer.clear();
      waiting = [];
    },
  };
}

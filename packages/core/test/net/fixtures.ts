import {
  nobleSecp,
  unixNow,
  type Hex,
  type KeyPair,
  type NostrEvent,
  type SyncCursor,
  type SyncPosition,
  type Timing,
  type WrapSource,
} from "../../src/index";
import { signEvent } from "../../src/event";
import { randomKeyPair } from "../../src/secp";

export const FAST: Partial<Timing> = {
  connectTimeout: 500,
  answerTimeout: 300,
  retryBase: 20,
  retryMax: 100,
  hostileDelay: 5_000,
  stableAfter: 200,
  idleClose: 100,
  heartbeat: 5_000,
  eventInterval: 1,
  requestInterval: 1,
};

export const newKey = () => randomKeyPair(nobleSecp);

export function wrapTo(to: Hex, createdAt = unixNow(), author: KeyPair = newKey()): NostrEvent {
  return signEvent(nobleSecp, { kind: 1059, created_at: createdAt, tags: [["p", to]], content: "x" }, author);
}

export function memoryCursor(): SyncCursor & { values: Map<string, SyncPosition> } {
  const values = new Map<string, SyncPosition>();
  return {
    values,
    get: (relayUrl, key) => values.get(`${relayUrl} ${key}`),
    set: (relayUrl, key, position) => values.set(`${relayUrl} ${key}`, position),
  };
}

/** Every key on every relay. */
export function sources(keys: readonly Hex[], relays: readonly string[]): WrapSource[] {
  return keys.map((key) => ({ key, relays }));
}

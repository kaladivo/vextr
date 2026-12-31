import { signEvent, type EventTemplate, type NostrEvent, type Tag } from "../event";
import { KIND } from "../kinds";
import { base64 } from "@scure/base";
import { randomBytes, randomKeyPair, type Secp } from "../secp";
import { expirationTag } from "../tags";
import { MINUTE, unixNow } from "../time";
import { authEvent } from "./auth";
import { DEFAULT_LIMITS, fetchRelayInfo, type RelayInfo, type RelayLimits } from "./info";
import type { RelayMessage } from "./message";
import { classifyReason } from "./reason";
import { openSocket } from "./socket";
import { createTimer } from "./timer";
import type { RelayUrl } from "./url";

/** `open`: anyone reads wraps. `gated`: only the recipient, after a login. `broken`: the recipient cannot read either. */
export type WrapAccess = "open" | "gated" | "broken";

export type RelayProbe = {
  readonly relay: RelayUrl;
  readonly checkedAt: number;
  readonly limits: RelayLimits;
  readonly info: RelayInfo | null;
} & (
  | { readonly usable: false; readonly reason: string }
  | {
      readonly usable: true;
      readonly access: WrapAccess;
      /** Whether a delete request by the recipient really removes a wrap. */
      readonly recipientCanDelete: boolean;
      /** From the first request to its answer. */
      readonly latencyMs: number;
    }
);

/** Expiry of events. Without it old messages would stay for good. */
const EXPIRATION_NIP = 40;

/**
 * Readers of the market never log in. They all hold the key of an offer, so where the recipient can delete, each of
 * them could delete it for everyone. All other relays still fit the inboxes.
 */
export const fitsMarket = (probe: RelayProbe) => probe.usable && probe.access === "open" && !probe.recipientCanDelete;

class ProbeFailure extends Error {}

/** Tries the relay out with throwaway keys and one small wrap that expires in ten minutes. Sends at most four events. */
export async function probeRelay(secp: Secp, relay: RelayUrl, timeoutMs = 8_000): Promise<RelayProbe> {
  const [info, tested] = await Promise.all([
    fetchRelayInfo(relay, timeoutMs),
    testWraps(secp, relay, timeoutMs).catch((error: unknown) => {
      if (error instanceof ProbeFailure) return { usable: false as const, reason: error.message };
      throw error;
    }),
  ]);
  const expires = info?.supportedNips.includes(EXPIRATION_NIP) ?? false;
  const outcome = tested.usable && !expires ? { usable: false as const, reason: "keeps messages forever" } : tested;
  return { relay, checkedAt: unixNow(), info, limits: info?.limits ?? DEFAULT_LIMITS, ...outcome };
}

async function testWraps(secp: Secp, relay: RelayUrl, timeoutMs: number) {
  const reader = randomKeyPair(secp);
  const once = randomKeyPair(secp);
  const session = await openSession(relay, timeoutMs);
  const now = unixNow();
  const template = (kind: number, tags: Tag[], content: string): EventTemplate => ({ kind, created_at: now, tags, content });
  const expiration = expirationTag(now + 10 * MINUTE);
  const wrap = signEvent(
    secp,
    template(KIND.wrap, [["p", reader.pk], expiration], base64.encode(randomBytes(300))),
    once,
  );
  const deletion = template(KIND.delete, [["e", wrap.id], ["k", String(KIND.wrap)], expiration], "");

  try {
    const started = Date.now();
    let read = await session.read(reader.pk, wrap.id);
    const latencyMs = Date.now() - started;
    const stored = await session.publish(wrap);
    if (!stored.accepted) throw new ProbeFailure(stored.reason || "does not store private messages");

    // The first read only told whether the relay asks for a login. This one also shows a relay that hides silently.
    if (read !== "auth") read = await session.read(reader.pk, wrap.id);
    if (read === "found") {
      const canDelete = await deletes();
      return { usable: true as const, access: "open" as const, recipientCanDelete: canDelete, latencyMs };
    }
    const challenge = await session.challenge();
    const loggedIn = challenge !== null && (await session.login(authEvent(secp, relay, challenge, reader)));
    const found = loggedIn && (await session.read(reader.pk, wrap.id)) === "found";
    const access: WrapAccess = found ? "gated" : "broken";
    return { usable: true as const, access, recipientCanDelete: found && (await deletes()), latencyMs };
  } finally {
    session.close();
  }

  async function deletes(): Promise<boolean> {
    await session.publish(signEvent(secp, deletion, reader));
    const gone = (await session.read(reader.pk, wrap.id)) === "missing";
    if (!gone) await session.publish(signEvent(secp, deletion, once));
    return gone;
  }
}

type Read = "found" | "missing" | "auth";

/** One question at a time on one socket. Every step fails after the timeout. */
async function openSession(relay: RelayUrl, timeoutMs: number) {
  let challenge: string | null = null;
  let failure: string | undefined;
  /** Returns true when the message is the one it waits for. */
  let step: ((message: RelayMessage) => boolean) | undefined;
  let settle: { done(): void; fail(reason: string): void } | undefined;
  const timer = createTimer(() => settle?.fail("no answer in time"));

  const wait = (until: (message: RelayMessage) => boolean) =>
    new Promise<void>((resolve, reject) => {
      const end = () => {
        timer.clear();
        step = settle = undefined;
      };
      const fail = (reason: string) => {
        end();
        reject(new ProbeFailure(reason));
      };
      if (failure !== undefined) return fail(failure);
      step = until;
      settle = {
        fail,
        done() {
          end();
          resolve();
        },
      };
      timer.set(timeoutMs);
    });

  const socket = openSocket(relay, timeoutMs, {
    opened: () => settle?.done(),
    received(message) {
      if (message.type === "auth") challenge = message.challenge;
      if (step?.(message)) settle?.done();
    },
    closed(reason) {
      failure = reason;
      settle?.fail(reason);
    },
  });
  await wait(() => false);

  let requests = 0;

  async function ask(verb: "EVENT" | "AUTH", event: NostrEvent) {
    let answer = { accepted: false, reason: "" };
    socket.send([verb, event]);
    await wait((message) => {
      if (message.type !== "ok" || message.id !== event.id) return false;
      answer = message;
      return true;
    });
    return answer;
  }

  return {
    publish: (event: NostrEvent) => ask("EVENT", event),
    login: async (event: NostrEvent) => (await ask("AUTH", event)).accepted,
    async read(recipient: string, id: string): Promise<Read> {
      const sub = `p${requests++}`;
      let result: Read = "missing";
      let refusal: string | undefined;
      socket.send(["REQ", sub, { kinds: [KIND.wrap], "#p": [recipient], limit: 1 }]);
      await wait((message) => {
        if (message.type === "event" && message.sub === sub && message.event.id === id) result = "found";
        if (message.type === "eose" && message.sub === sub) return true;
        if (message.type !== "closed" || message.sub !== sub) return false;
        refusal = message.reason;
        return true;
      });
      if (refusal === undefined) {
        socket.send(["CLOSE", sub]);
        return result;
      }
      if (classifyReason(refusal) === "auth") return "auth";
      throw new ProbeFailure(refusal || "refuses to be read");
    },
    /** Some relays send the challenge only after they refuse something. */
    async challenge(): Promise<string | null> {
      if (challenge === null) await wait(({ type }) => type === "auth").catch(() => {});
      return challenge;
    },
    close: socket.close,
  };
}

import { utf8ToBytes } from "@noble/hashes/utils.js";
import type { NostrEvent } from "../event";
import type { Hex } from "../secp";
import type { Pacer } from "./pacer";
import { classifyReason } from "./reason";
import { createTimer } from "./timer";
import { backoff, clock, type Timing } from "./timing";
import type { RelayUrl } from "./url";

/** `failed` is worth another try later, `rejected` is not. */
export type PublishResult = {
  readonly relay: RelayUrl;
  readonly status: "accepted" | "rejected" | "failed";
  readonly reason: string;
};

/** Null when the app cannot make the event. */
export type EventBuilder = () => NostrEvent | null;

type Job = {
  readonly build: EventBuilder;
  readonly urgent: boolean;
  readonly finish: (status: PublishResult["status"], reason: string) => void;
  attempts: number;
  notBefore: number;
  /** Set while the event waits for the relay's answer. */
  sent?: { readonly id: Hex; readonly answerBy: number };
  triedAuth?: boolean;
};

export type PublisherLink = {
  readonly relay: RelayUrl;
  readonly timing: Timing;
  readonly pacer: Pacer;
  readonly maxMessageLength: number;
  isOpen(): boolean;
  send(event: NostrEvent): void;
  authenticate(done: (ok: boolean) => void): void;
};

export type Publisher = {
  add(build: EventBuilder, urgent: boolean): Promise<PublishResult>;
  pending(): number;
  /** Without those that the relay did not take on the second try either. The next tries can go on for a minute. */
  hopeful(): number;
  /** The connection is open. */
  opened(): void;
  /** The connection ended. Unanswered events go again on the next one. */
  interrupted(): void;
  answered(id: Hex, accepted: boolean, reason: string, waitMs?: number): void;
  failAll(reason: string): void;
};

const MAX_ATTEMPTS = 6;
const MAX_IN_FLIGHT = 10;

export function createPublisher(link: PublisherLink): Publisher {
  const jobs = new Set<Job>();
  const timer = createTimer(pump);

  function retry(job: Job, reason: string, delay = backoff(job.attempts, link.timing)) {
    job.sent = undefined;
    if (job.attempts >= MAX_ATTEMPTS) return job.finish("failed", reason);
    job.notBefore = clock() + delay;
  }

  function send(job: Job) {
    const event = job.build();
    if (!event) return job.finish("rejected", "cannot build the event");
    if (utf8ToBytes(JSON.stringify(["EVENT", event])).length > link.maxMessageLength) {
      return job.finish("rejected", "larger than this relay accepts");
    }
    link.pacer.take();
    job.attempts += 1;
    job.sent = { id: event.id, answerBy: clock() + link.timing.answerTimeout };
    link.send(event);
  }

  /** Sends what may go now and sets the timer for the next moment something changes. */
  function pump() {
    timer.clear();
    if (!link.isOpen()) return;
    const now = clock();
    for (const job of jobs) {
      if (job.sent && job.sent.answerBy <= now) retry(job, "no answer");
    }
    const all = [...jobs];
    const inFlight = all.flatMap(({ sent }) => (sent ? [sent.answerBy] : []));
    const waiting = all.filter(({ sent }) => !sent);
    const due = waiting.filter((job) => job.notBefore <= now);
    const next = due.find((job) => job.urgent) ?? due[0];
    const hasRoom = inFlight.length < MAX_IN_FLIGHT;
    if (next && hasRoom && link.pacer.delay() === 0) {
      send(next);
      return timer.set(0);
    }
    const moments = [...inFlight, ...waiting.map((job) => job.notBefore).filter((at) => at > now)];
    if (next && hasRoom) moments.push(now + link.pacer.delay());
    if (moments.length > 0) timer.set(Math.max(0, moments.reduce((a, b) => Math.min(a, b)) - now));
  }

  function refused(job: Job, reason: string, waitMs?: number) {
    switch (classifyReason(reason)) {
      case "duplicate":
        return job.finish("accepted", reason);
      case "auth":
        if (job.triedAuth) return job.finish("rejected", reason);
        job.triedAuth = true;
        // Stays marked as sent, so nothing repeats it before the login is answered.
        return link.authenticate((ok) => {
          if (ok) retry(job, reason, 0);
          else job.finish("rejected", reason);
          pump();
        });
      case "rate":
        link.pacer.pause(waitMs ?? backoff(job.attempts, link.timing));
        return retry(job, reason, 0);
      case "permanent":
        return job.finish("rejected", reason);
      case "transient":
        return retry(job, reason);
    }
  }

  return {
    add: (build, urgent) =>
      new Promise((resolve) => {
        const job: Job = {
          build,
          urgent,
          attempts: 0,
          notBefore: 0,
          finish(status, reason) {
            jobs.delete(job);
            resolve({ relay: link.relay, status, reason });
          },
        };
        jobs.add(job);
        timer.set(0);
      }),
    pending: () => jobs.size,
    hopeful: () => [...jobs].filter(({ attempts, sent }) => attempts < 2 || (attempts === 2 && sent !== undefined)).length,
    opened: pump,
    interrupted() {
      timer.clear();
      for (const job of jobs) {
        job.triedAuth = false;
        if (job.sent) retry(job, "connection closed", 0);
      }
    },
    answered(id, accepted, reason, waitMs) {
      const job = [...jobs].find(({ sent }) => sent?.id === id);
      if (!job) return;
      if (accepted) job.finish("accepted", reason);
      else refused(job, reason, waitMs);
      pump();
    },
    failAll(reason) {
      for (const job of jobs) job.finish("failed", reason);
    },
  };
}

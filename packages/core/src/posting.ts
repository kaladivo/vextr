import { replacedTemplate } from "./body";
import { currentEpoch, isReachable, type OwnEpoch } from "./epoch";
import { eventId, type EventTemplate, type NostrEvent } from "./event";
import { bodyKey, offerKey } from "./keys";
import type { RelayUrl } from "./net/url";
import { isValidOffer, offerTemplate, type Offer } from "./offer";
import { check } from "./parse";
import { pointerTemplate } from "./pointer";
import { targetsFor, type Audience, type Network, type Target } from "./reach";
import { randomBelow, type Hex, type Secp } from "./secp";
import { DAY, POINTER_LIFETIME } from "./time";
import { wrapRumor } from "./wrap";

/** So a pointer has 14 days left, as many as the offer, when the author was last here. */
const RENEW_POINTER = 21 * DAY;

/** One body key of an offer. Its pointers name the relays. */
export type Generation = OwnEpoch;

/** Everything this account stores about an offer of mine. */
export type OwnOffer = {
  readonly offer: Offer;
  readonly audience: Audience;
  /** All of them, because older ones still have to be marked as replaced. */
  readonly generations: readonly Generation[];
};

/** Who a pointer was sent to. */
export type Recipient = Pick<Target, "type" | "owner" | "pubkey">;

/**
 * True before the first post, after all my relays changed, and when somebody who has the current body key is no longer
 * in the audience. `sentTo` are the targets recorded for the current generation. `network` must be complete, because a
 * missing circle looks like a removed one.
 */
export function needsNewGeneration(
  { offer, audience, generations }: OwnOffer,
  network: Network,
  myRelays: readonly RelayUrl[],
  sentTo: readonly Recipient[],
  done: ReadonlyMap<string, number>,
): boolean {
  if (offer.status === "ended") return false;
  const current = currentEpoch(generations);
  if (!current || !isReachable(current, myRelays)) return true;
  const targets = targetsFor(audience, network);
  const owners = new Set(targets.map(({ type, owner }) => `${type} ${owner}`));
  if (sentTo.some(({ type, owner }) => !owners.has(`${type} ${owner}`))) return true;

  // A friend changed the circle. Those with the old one have read what is posted, so this can wait for the next edit.
  const isPosted = current.relays.some((relay) => done.has(bodyDoneKey(offer, current, relay)));
  const pubkeys = new Set(targets.map(({ pubkey }) => pubkey));
  return !isPosted && sentTo.some(({ type, pubkey }) => type === "friend" && !pubkeys.has(pubkey));
}

/** One event to send to `relays`. Build it with `jobWrap`, and store `doneKey` with the time for each relay that took it. */
export type Job = {
  readonly offer: Offer;
  readonly generation: Generation;
  readonly relays: readonly RelayUrl[];
} & (
  | { readonly type: "body" | "replaced" }
  /** Record `target` for the generation before sending. */
  | { readonly type: "pointer"; readonly target: Target }
);

export function doneKey(job: Job, relay: RelayUrl): string {
  if (job.type === "body") return bodyDoneKey(job.offer, job.generation, relay);
  return `${job.generation.id}/${job.type === "pointer" ? job.target.pubkey : "replaced"}/${relay}`;
}

/** Names the content, because two devices can make the same revision in the same second. */
function bodyDoneKey(offer: Offer, { id }: Generation, relay: RelayUrl): string {
  return `${id}/body/${eventId({ ...offerTemplate(offer), pubkey: offer.id })}/${relay}`;
}

/**
 * What still has to be sent: desired minus done. Run it at start, after every change, after every sync, and again after
 * a round that sent something. Bodies come first, so a pointer never leads nowhere.
 */
export function planPosting(
  offers: readonly OwnOffer[],
  network: Network,
  done: ReadonlyMap<string, number>,
  now: number,
): Job[] {
  const live = offers.flatMap((own) => {
    const generation = currentEpoch(own.generations);
    return generation && own.offer.expiresAt > now ? [{ ...own, generation }] : [];
  });
  const bodies: Job[] = [];
  const pointers: Job[] = [];
  const replaced: Job[] = [];
  for (const { offer, audience, generation, generations } of live) {
    bodies.push({ type: "body", offer, generation, relays: generation.relays });
    const targets = offer.status === "active" ? targetsFor(audience, network) : [];
    const own = targets.map((target): Job => ({ type: "pointer", offer, generation, target, relays: target.relays }));
    pointers.push(...own);
    // The end of the old body hides the offer from everyone who cannot read the new one yet. A dead relay of one friend
    // cannot delay it for more than a day.
    if (!generation.relays.some((relay) => done.has(bodyDoneKey(offer, generation, relay)))) continue;
    const hasMoved = own.every((job) => job.relays.some((relay) => done.has(doneKey(job, relay))));
    if (!hasMoved && generation.time + DAY > now) continue;
    for (const other of generations) {
      if (other !== generation) replaced.push({ type: "replaced", offer, generation: other, relays: other.relays });
    }
  }
  return [...bodies, ...shuffled(pointers), ...replaced].flatMap((job) => {
    const relays = job.relays.filter((relay) => {
      const postedAt = done.get(doneKey(job, relay));
      return postedAt === undefined || (job.type === "pointer" && postedAt + RENEW_POINTER <= now);
    });
    return relays.length > 0 ? [{ ...job, relays }] : [];
  });
}

/** A fixed order would show relays the order of my contacts. */
function shuffled<T>(items: readonly T[]): T[] {
  const result: T[] = [];
  for (const item of items) {
    const place = randomBelow(result.length + 1);
    result.splice(place, 0, item);
  }
  return result;
}

/** Throws `Invalid` for an offer that `isValidOffer` refuses. */
export function jobWrap(secp: Secp, root: Uint8Array, job: Job, now: number): NostrEvent {
  const { offer, generation } = job;
  const author = offerKey(secp, root, offer.id);
  const body = bodyKey(secp, root, offer.id, generation.id);
  // The same for all, or the expiry would tell which kind of message a wrap holds.
  const send = (template: EventTemplate, to: Hex) =>
    wrapRumor(secp, template, { author, to, now, relayExpiry: now + POINTER_LIFETIME }).wrap;
  switch (job.type) {
    case "body":
      check(isValidOffer(offer), "offer");
      return send(offerTemplate(offer), body.pk);
    case "pointer":
      return send(pointerTemplate(author.pk, body, generation.relays, job.target, now), job.target.pubkey);
    case "replaced":
      return send(replacedTemplate(now), body.pk);
  }
}

import { tagValue, type EventTemplate, type Rumor } from "./event";
import { KIND } from "./kinds";
import { OFFER_LIFETIME, parseOffer, type OfferVersion } from "./offer";
import type { Body, ReceivedOffer } from "./pointer";
import type { Hex } from "./secp";
import { byText, sorted } from "./sorted";
import { HOUR } from "./time";

/** Something the author wrote to a body key. A null version means that the key was replaced and is dead. */
export type BodyEvent = { readonly body: Hex; readonly version: OfferVersion | null };

/** The last event of a body key. Whoever has no newer key loses the offer. */
export function replacedTemplate(now: number): EventTemplate {
  return { kind: KIND.offer, created_at: now, tags: [["status", "replaced"]], content: "" };
}

/** Null unless the offer key itself wrote it. Every reader has the body key, so others could write to it. */
export function parseBody(rumor: Rumor, offerPubkey: Hex, body: Hex, now: number): BodyEvent | null {
  if (rumor.kind !== KIND.offer || rumor.pubkey !== offerPubkey) return null;
  if (tagValue(rumor, "status") === "replaced") return { body, version: null };
  const version = parseOffer(rumor);
  // An hour of slack for clocks. Without a limit, one author could fill the storage of all readers for good.
  return version && version.offer.expiresAt <= now + OFFER_LIFETIME + HOUR ? { body, version } : null;
}

/** What a reader keeps per offer key. Ended offers stay until `forgetAt`, or an old version would bring them back. */
export type StoredOffer = {
  readonly version: OfferVersion | null;
  readonly replaced: readonly Hex[];
  readonly forgetAt: number;
};

/** The highest revision wins, then the last edit, then the lowest id. The order of arrival does not matter. */
export function storeBody(stored: StoredOffer | null, { body, version }: BodyEvent): StoredOffer {
  const { replaced, forgetAt } = stored ?? { replaced: [], forgetAt: 0 };
  const current = stored?.version ?? null;
  if (!version) return { version: current, replaced: sorted(new Set([...replaced, body]), byText), forgetAt };
  const [winner = version] = sorted(
    current ? [current, version] : [version],
    (a, b) => b.offer.revision - a.offer.revision || b.offer.editedAt - a.offer.editedAt || byText(a.rumorId, b.rumorId),
  );
  return { version: winner, replaced, forgetAt: Math.max(forgetAt, version.offer.expiresAt) };
}

/** The keys to subscribe to. A replaced one is dead for good. */
export function bodiesToFollow(stored: StoredOffer | null, { bodies }: ReceivedOffer): Body[] {
  return bodies.filter(({ key }) => !stored?.replaced.includes(key.pk));
}

/** What to show. Null when the offer has ended, has expired, or is no longer meant for me. */
export function visibleOffer(stored: StoredOffer, received: ReceivedOffer, now: number): OfferVersion | null {
  const { version } = stored;
  const isMine = bodiesToFollow(stored, received).length > 0;
  return isMine && version?.offer.status === "active" && version.offer.expiresAt > now ? version : null;
}

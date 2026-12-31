import { compareAttestations, parseAttestation, type Attestation, type Attester } from "./attestation";
import { signEvent, tagValue, verifyEvent, type NostrEvent } from "./event";
import { KIND } from "./kinds";
import type { RelayUrl } from "./net/url";
import { parsed, readJson } from "./parse";
import { randomBelow, type Hex, type KeyPair, type Secp } from "./secp";
import { byText } from "./sorted";
import { expirationTag, readExpiration, readRelays, relayTags } from "./tags";
import { DAY } from "./time";

/** Says where the holder of an identifier can be reached. */
export type Discovery = {
  readonly pubkey: Hex;
  readonly hash: Hex;
  readonly relays: readonly RelayUrl[];
  readonly attestation: Attestation;
  readonly eventId: Hex;
  readonly createdAt: number;
};

/**
 * The time of my next event: a random second of the day before, because the real one would tell when I use the app, or
 * right after `last`. Never one second for everybody, because relays are read page by page.
 */
export const discoveryTime = (now: number, last: number | null) =>
  Math.max(now - (now % DAY) - 1 - randomBelow(DAY), last === null ? 0 : last + 1);

/** `time` comes from `discoveryTime`, here and in `buildDiscoveryRemoval`. */
export function buildDiscovery(
  secp: Secp,
  discovery: KeyPair,
  attestation: Attestation,
  inboxRelays: readonly RelayUrl[],
  time: number,
): NostrEvent {
  const tags = [["d", attestation.hash], expirationTag(attestation.expiresAt), ...relayTags(inboxRelays)];
  return signEvent(
    secp,
    { kind: KIND.discovery, created_at: time, tags, content: JSON.stringify(attestation.event) },
    discovery,
  );
}

/**
 * Takes the place of my event for as long as somebody else could publish that one again. A NIP-09 deletion would stay for
 * good, and some relays ignore it.
 */
export function buildDiscoveryRemoval(secp: Secp, discovery: KeyPair, { hash, expiresAt }: Attestation, time: number): NostrEvent {
  const tags = [["d", hash], expirationTag(expiresAt)];
  return signEvent(secp, { kind: KIND.discovery, created_at: time, tags, content: "" }, discovery);
}

/** Null for noise. Relays are not trusted, so a bad event is normal. */
export function parseDiscovery(
  secp: Secp,
  event: NostrEvent,
  trusted: readonly Attester[],
  now: number,
): Discovery | null {
  if (event.kind !== KIND.discovery) return null;
  const content = parsed(() => ({
    attestation: readJson(event.content, "attestation"),
    relays: readRelays(event),
    expiresAt: readExpiration(event),
  }));
  const attestation = content && parseAttestation(secp, content.attestation, trusted, now);
  const valid =
    attestation &&
    attestation.pubkey === event.pubkey &&
    attestation.hash === tagValue(event, "d") &&
    attestation.expiresAt === content.expiresAt &&
    verifyEvent(secp, event);
  if (!valid) return null;
  const { pubkey, id: eventId, created_at: createdAt } = event;
  return { pubkey, hash: attestation.hash, relays: content.relays, attestation, eventId, createdAt };
}

/** Picks one key per hash: whoever verified the identifier last. The newest event of that key wins. */
export function resolveDiscoveries(candidates: readonly Discovery[]): Map<Hex, Discovery> {
  const best = new Map<Hex, Discovery>();
  for (const candidate of candidates) {
    const current = best.get(candidate.hash);
    if (!current || compareDiscoveries(candidate, current) < 0) best.set(candidate.hash, candidate);
  }
  return best;
}

function compareDiscoveries(a: Discovery, b: Discovery): number {
  return (
    compareAttestations(a.attestation, b.attestation) || b.createdAt - a.createdAt || byText(a.eventId, b.eventId)
  );
}

/** `found` are the winners. Those of others for identifiers of mine, whom my friends find instead of me. */
export function foreignStatements(mine: readonly Attestation[], found: readonly Attestation[]): Attestation[] {
  return found.filter((other) =>
    mine.some((own) => own.hash === other.hash && own.pubkey !== other.pubkey && compareAttestations(other, own) <= 0),
  );
}

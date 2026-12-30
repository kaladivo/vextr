import { compareAttestations, parseAttestation, type Attestation, type Attester } from "./attestation";
import { signEvent, tagValue, verifyEvent, type NostrEvent } from "./event";
import { KIND } from "./kinds";
import type { RelayUrl } from "./net/url";
import { parsed, readJson } from "./parse";
import type { Hex, KeyPair, Secp } from "./secp";
import { byText } from "./sorted";
import { expirationTag, readExpiration, readRelays, relayTags } from "./tags";

/** Says where the holder of an identifier can be reached. */
export type Discovery = {
  readonly pubkey: Hex;
  readonly hash: Hex;
  readonly relays: readonly RelayUrl[];
  readonly attestation: Attestation;
  readonly eventId: Hex;
  readonly createdAt: number;
};

export function buildDiscovery(
  secp: Secp,
  discovery: KeyPair,
  attestation: Attestation,
  inboxRelays: readonly RelayUrl[],
  now: number,
): NostrEvent {
  const tags = [["d", attestation.hash], expirationTag(attestation.expiresAt), ...relayTags(inboxRelays)];
  return signEvent(
    secp,
    { kind: KIND.discovery, created_at: now, tags, content: JSON.stringify(attestation.event) },
    discovery,
  );
}

export function buildDiscoveryRemoval(secp: Secp, discovery: KeyPair, hash: Hex, now: number): NostrEvent {
  const tags = [
    ["a", `${KIND.discovery}:${discovery.pk}:${hash}`],
    ["k", String(KIND.discovery)],
  ];
  return signEvent(secp, { kind: KIND.delete, created_at: now, tags, content: "" }, discovery);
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

/** Keys that directories attested for one of my identifiers although they are not mine. Show an alarm. */
export function foreignKeys(mine: ReadonlyMap<Hex, Hex>, found: readonly Discovery[]): Discovery[] {
  return found.filter((discovery) => mine.has(discovery.hash) && mine.get(discovery.hash) !== discovery.pubkey);
}

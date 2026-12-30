import { macOf, sameMac } from "./circle";
import { tagValue, type EventTemplate, type Rumor } from "./event";
import { KIND } from "./kinds";
import type { RelayUrl } from "./net/url";
import { check, parsed, readHex, readOneOf } from "./parse";
import type { Reader, Target } from "./reach";
import { bytesToHex, hexToBytes, isValidSecretKey, keyPair, type Hex, type KeyPair, type Secp } from "./secp";
import { byText, sorted } from "./sorted";
import { expirationTag, readExpiration, readRelays, relayTags } from "./tags";
import { DAY, HOUR, POINTER_LIFETIME } from "./time";

/** Tells one circle where the offer body is and how to open it. Sealed by the offer key. */
export function pointerTemplate(
  offerPubkey: Hex,
  body: KeyPair,
  bodyRelays: readonly RelayUrl[],
  target: Target,
  now: number,
): EventTemplate {
  return {
    kind: KIND.pointer,
    created_at: now,
    tags: [
      ["body", bytesToHex(body.sk)],
      ["target", target.type],
      ["mac", macOf(target.macKey, [offerPubkey, body.pk, target.pubkey], target.type)],
      expirationTag(now + POINTER_LIFETIME),
      ...relayTags(bodyRelays),
    ],
    content: "",
  };
}

/** Where a body is read, until the pointer expires. */
export type Body = { readonly key: KeyPair; readonly relays: readonly RelayUrl[]; readonly expiresAt: number };

/** A pointer that arrived and passed every check. */
export type Arrival = {
  readonly offerPubkey: Hex;
  readonly body: Body;
  readonly sentAt: number;
  readonly reader: Reader;
};

/** `rumor` comes from `openWrap` with the key of `reader`. Null when it was made by someone outside the circle. */
export function parsePointer(secp: Secp, rumor: Rumor, reader: Reader, now: number): Arrival | null {
  if (rumor.kind !== KIND.pointer) return null;
  return parsed(() => {
    const type = readOneOf(tagValue(rumor, "target"), "target", ["contact", "friend", "mailbox", "club"]);
    const secret = hexToBytes(readHex(tagValue(rumor, "body"), "body"));
    const mac = readHex(tagValue(rumor, "mac"), "mac");
    const relays = readRelays(rumor);
    const expiresAt = readExpiration(rumor) ?? 0;
    // An hour of slack for clocks.
    check(expiresAt > now && expiresAt <= now + POINTER_LIFETIME + HOUR, "expiration");
    check(rumor.created_at <= now + HOUR, "time");
    check(type === reader.type && isValidSecretKey(secret), "pointer");
    const key = keyPair(secp, secret);
    const { macKey, key: target } = reader.circle;
    check(sameMac(mac, macOf(macKey, [rumor.pubkey, key.pk, target.pk], type)), "mac");
    return { offerPubkey: rumor.pubkey, body: { key, relays, expiresAt }, sentAt: rumor.created_at, reader };
  });
}

/** One offer with every way it reached me. */
export type ReceivedOffer = {
  readonly offerPubkey: Hex;
  /** Follow all that are not replaced, newest first. The author may have moved the offer before every pointer arrived. */
  readonly bodies: readonly Body[];
  readonly readers: readonly Reader[];
};

/** An honest author has one or two at a time. Without a limit, one offer could name thousands of keys and relays. */
const MAX_BODIES = 3;

export function mergeArrivals(arrivals: readonly Arrival[]): Map<Hex, ReceivedOffer> {
  const offers = new Map<Hex, ReceivedOffer>();
  const newestFirst = sorted(arrivals, (a, b) => b.sentAt - a.sentAt || byText(a.body.key.pk, b.body.key.pk));
  for (const { offerPubkey, body, reader } of newestFirst) {
    const { bodies, readers } = offers.get(offerPubkey) ?? { bodies: [], readers: [] };
    offers.set(offerPubkey, {
      offerPubkey,
      bodies:
        bodies.length >= MAX_BODIES || bodies.some(({ key }) => key.pk === body.key.pk) ? bodies : [...bodies, body],
      readers: readers.some(({ circle }) => circle.key.pk === reader.circle.key.pk) ? readers : [...readers, reader],
    });
  }
  return offers;
}

const CROWD_LIMIT = 30;
const CROWD_WINDOW = 14 * DAY;

/** Contact circles to show as one row: so many people saved the number that it connects strangers, such as a taxi. */
export function crowdedCircles(arrivals: readonly Arrival[], now: number): Set<Hex> {
  const offers = new Map<Hex, Set<Hex>>();
  for (const { reader, offerPubkey, sentAt } of arrivals) {
    if (reader.route.via !== "contact" || sentAt < now - CROWD_WINDOW) continue;
    const circle = reader.circle.key.pk;
    offers.set(circle, (offers.get(circle) ?? new Set()).add(offerPubkey));
  }
  return new Set([...offers].filter(([, authors]) => authors.size > CROWD_LIMIT).map(([circle]) => circle));
}

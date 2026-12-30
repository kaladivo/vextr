import { macOf, sameMac, type Circle } from "./circle";
import type { Identifier } from "./identifier";
import { bodyKey, deriveBytes, offerKey } from "./keys";
import type { ReceivedOffer } from "./pointer";
import { currentEpoch } from "./epoch";
import type { OwnOffer } from "./posting";
import type { Network, Route } from "./reach";
import type { Hex, Secp } from "./secp";
import { sorted } from "./sorted";

/** Shows the author that I could read the offer, and at most one circle it came through. */
export type RequestProof = {
  readonly mac: Hex;
  /** Null when the offer came to my mailbox, because the mailbox would name me. */
  readonly circle: { readonly pubkey: Hex; readonly mac: Hex } | null;
};

/** Circles that say more about me come later. */
const PROOF_ORDER: readonly Route["via"][] = ["contact", "friend", "club", "own number", "own"];

const readerMacKey = (bodySecret: Uint8Array) => deriveBytes(bodySecret, "request");

/** Null only for an offer without a body. */
export function proveRequest(received: ReceivedOffer, requestPubkey: Hex): RequestProof | null {
  const { offerPubkey, bodies, readers } = received;
  const [body] = bodies;
  if (!body) return null;
  const [best] = sorted(
    readers.filter(({ type }) => type !== "mailbox"),
    (a, b) => PROOF_ORDER.indexOf(a.route.via) - PROOF_ORDER.indexOf(b.route.via),
  );
  return {
    mac: macOf(readerMacKey(body.key.sk), [requestPubkey, offerPubkey]),
    circle: best ? circleProof(best.circle, offerPubkey, requestPubkey) : null,
  };
}

function circleProof({ key, macKey }: Circle, offerPubkey: Hex, requestPubkey: Hex) {
  return { pubkey: key.pk, mac: macOf(macKey, [offerPubkey, requestPubkey, key.pk]) };
}

/** `unproven`: the person could read the offer, and nothing more is certain. */
export type RequestRoute = Exclude<Route, { via: "own number" }> | { readonly via: "unproven" };

/** How the person who sent a request is connected to me. Null when they never had the offer. */
export function checkRequest(
  secp: Secp,
  root: Uint8Array,
  proof: RequestProof,
  requestPubkey: Hex,
  { offer, audience, generations }: OwnOffer,
  network: Network,
): RequestRoute | null {
  const offerPubkey = offerKey(secp, root, offer.id).pk;
  const read = generations.find(({ id }) => {
    const macKey = readerMacKey(bodyKey(secp, root, offer.id, id).sk);
    return sameMac(proof.mac, macOf(macKey, [requestPubkey, offerPubkey]));
  });
  if (!read) return null;
  // Everyone who has the current body key of a friends-only offer is a friend. An older key may belong to a removed one,
  // and a club member could leave the club out.
  const isFriend = audience.to === "friends" && audience.clubs.length === 0 && read === currentEpoch(generations);
  if (!proof.circle) return { via: isFriend ? "own" : "unproven" };

  const { pubkey, mac } = proof.circle;
  const circles: { circle: Circle; route: RequestRoute }[] = [
    ...network.contacts.map(({ circle, identifier }) => ({ circle, route: { via: "contact", identifier } as const })),
    ...network.friends.map(({ circle, peer }) => ({ circle, route: { via: "friend", peer } as const })),
    ...network.clubs.map(({ circle }) => ({ circle, route: { via: "club", club: circle.key.pk } as const })),
  ];
  const match = circles.find(({ circle }) => circle.key.pk === pubkey);
  const valid = match && sameMac(mac, circleProof(match.circle, offerPubkey, requestPubkey).mac);
  return valid ? match.route : { via: "unproven" };
}

/** English wording of the spec. The proof cannot tell the owner of a number from those who saved it. */
export function requestText(route: RequestRoute, nameOf: (id: Identifier | Hex) => string): string {
  switch (route.via) {
    case "own":
      return "One of your friends";
    case "contact":
      return `Is ${nameOf(route.identifier)}, or has ${nameOf(route.identifier)}'s number`;
    case "friend":
      return `Is ${nameOf(route.peer)}, or a friend of ${nameOf(route.peer)}`;
    case "club":
      return `Member of ${nameOf(route.club)}`;
    case "unproven":
      return "Could read your offer";
  }
}

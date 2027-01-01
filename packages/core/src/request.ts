import { macOf, sameMac, type Circle } from "./circle";
import { currentEpoch } from "./epoch";
import { bodyKey, deriveBytes, offerKey } from "./keys";
import type { ReceivedOffer } from "./pointer";
import type { OwnOffer } from "./posting";
import type { Network, Route } from "./reach";
import { bytesToHex, type Hex, type KeyPair, type Secp } from "./secp";
import { byText, sorted } from "./sorted";

export type CircleProof = { readonly pubkey: Hex; readonly mac: Hex };

/** Shows the author that I could read the offer, and what we have in common. */
export type RequestProof = {
  readonly mac: Hex;
  /** Circles it came through. Never my mailbox, because it would name me. */
  readonly circles: readonly CircleProof[];
  /** Empty unless the author is one of my friends, who then finds the circle of their own among these. */
  readonly friends: readonly Hex[];
};

/** Keeps a request with a long text below the size that receivers accept. With this many there may be more. */
export const MAX_CIRCLE_PROOFS = 20;
/** Always this many, filled up with made-up ones, so that nobody can count my friends. */
export const FRIEND_PROOFS = 128;
/** Short, because the whole list goes into one message. */
export const FRIEND_PROOF_BYTES = 8;

/** Friends come first, and numbers last, because there are the most of them. */
const PROOF_ORDER: readonly Route["via"][] = ["friend", "club", "contact"];

const readerMacKey = (bodySecret: Uint8Array) => deriveBytes(bodySecret, "request");

/** `request` is my key for this offer, and `friends` are all of mine. Null only for an offer without a body. */
export function proveRequest(
  { offerPubkey, bodies, readers }: ReceivedOffer,
  request: KeyPair,
  friends: Network["friends"],
): RequestProof | null {
  const [body] = bodies;
  if (!body) return null;
  const isFromFriend = readers.some(({ route }) => route.via === "own");
  const shared = sorted(
    readers.filter(({ route }) => PROOF_ORDER.includes(route.via)),
    (a, b) => PROOF_ORDER.indexOf(a.route.via) - PROOF_ORDER.indexOf(b.route.via),
  );
  // My own number says the most about me, so it is only for an offer that reached me in no other way. Two would show
  // that both are mine.
  const ownNumber = readers.filter(({ route }) => route.via === "own number").slice(0, 1);
  const shown = shared.length > 0 || isFromFriend ? shared : ownNumber;
  return {
    mac: macOf(readerMacKey(body.key.sk), [request.pk, offerPubkey]),
    circles: shown.slice(0, MAX_CIRCLE_PROOFS).map(({ circle }) => circleProof(circle, offerPubkey, request.pk)),
    friends: isFromFriend ? friendProofs(friends, offerPubkey, request) : [],
  };
}

function circleProof({ key, macKey }: Circle, offerPubkey: Hex, requestPubkey: Hex): CircleProof {
  return { pubkey: key.pk, mac: macOf(macKey, [offerPubkey, requestPubkey, key.pk]) };
}

/** I do not know which friend wrote the offer, so there is one for each. Nobody can tell whose the others are. */
function friendProofs(friends: Network["friends"], offerPubkey: Hex, { sk, pk }: KeyPair): Hex[] {
  const proofs = friends.slice(0, FRIEND_PROOFS).map(({ circle }) => friendProof(circle, offerPubkey, pk));
  // The same when I ask again, or the real ones would be those that stay.
  const filler = bytesToHex(deriveBytes(sk, "friends", FRIEND_PROOFS * FRIEND_PROOF_BYTES));
  for (let i = proofs.length; i < FRIEND_PROOFS; i++) proofs.push(filler.slice(i * FRIEND_PROOF_BYTES * 2, (i + 1) * FRIEND_PROOF_BYTES * 2));
  return sorted(proofs, byText);
}

function friendProof({ key, macKey }: Circle, offerPubkey: Hex, requestPubkey: Hex): Hex {
  return macOf(macKey, [offerPubkey, requestPubkey, key.pk], "direct").slice(0, FRIEND_PROOF_BYTES * 2);
}

/** `unproven`: the person could read the offer, and nothing more is certain. */
export type RequestRoute = Exclude<Route, { via: "own number" }> | { readonly via: "unproven" };

/** All ways in which the person who sent a request is connected to me. Null when they never had the offer. */
export function checkRequest(
  secp: Secp,
  root: Uint8Array,
  proof: RequestProof,
  requestPubkey: Hex,
  { offer, audience, generations }: OwnOffer,
  network: Network,
): readonly RequestRoute[] | null {
  const offerPubkey = offerKey(secp, root, offer.id).pk;
  const read = generations.find(({ id }) => {
    const macKey = readerMacKey(bodyKey(secp, root, offer.id, id).sk);
    return sameMac(proof.mac, macOf(macKey, [requestPubkey, offerPubkey]));
  });
  if (!read) return null;
  // Everyone who has the current body key of a friends-only offer is a friend. An older key may belong to a removed one,
  // and a club member could leave the club out.
  const isReaderFriend = audience.to === "friends" && audience.clubs.length === 0 && read === currentEpoch(generations);
  // A removed friend may still have an older circle of mine.
  const [current] = network.own;
  const isFriend = isReaderFriend || (current && proof.friends.includes(friendProof(current.circle, offerPubkey, requestPubkey)));

  const macs = new Map(proof.circles.map(({ pubkey, mac }) => [pubkey, mac]));
  const isProven = ({ circle }: { readonly circle: Circle }) => {
    const mac = macs.get(circle.key.pk);
    return mac !== undefined && sameMac(mac, circleProof(circle, offerPubkey, requestPubkey).mac);
  };
  const routes: RequestRoute[] = [
    ...(isFriend ? [{ via: "own" } as const] : []),
    ...network.friends.filter(isProven).map(({ peer }) => ({ via: "friend", peer }) as const),
    ...network.contacts.filter(isProven).map(({ identifier }) => ({ via: "contact", identifier }) as const),
    ...network.clubs.filter(isProven).map(({ circle }) => ({ via: "club", club: circle.key.pk }) as const),
  ];
  return routes.length > 0 ? routes : [{ via: "unproven" }];
}

import type { Attestation } from "./attestation";
import { currentEpoch, isReachable, newestFirst, type Epoch, type OwnEpoch } from "./epoch";
import type { CircleGrant, Hello } from "./friend-message";
import type { Identifier } from "./identifier";
import type { Token } from "./link";
import type { RelayUrl } from "./net/url";
import type { Hex } from "./secp";
import { POINTER_LIFETIME } from "./time";

/** Which of my discovery keys. */
export type OwnKey = Identifier | "qr";

/** Everything this account stores about one friendship. All of it syncs between my devices. */
export type Friend = {
  /** The friend's discovery key. */
  readonly peer: Hex;
  /**
   * The discovery key of mine that the friend knows. All messages to the friend are written with it, and only those
   * sent to it count. Otherwise a friend could try out other keys and learn which ones are mine too.
   */
  readonly own: OwnKey;
  /** Where the friend reads this key's inbox. From the discovery event, the QR code or the newest hello. */
  readonly relays: readonly RelayUrl[];
  /** How we found each other. Null means a QR code. */
  readonly identifier: Identifier | null;
  /** When the friend last verified the identifier. */
  readonly verifiedAt: number | null;
  /** From the QR code I scanned, with the name I chose. Every hello carries it, because the first one may get lost. */
  readonly invite: { readonly token: Hex; readonly name: string } | null;
  readonly helloSent: boolean;
  /** Time of the newest hello from the friend. */
  readonly heardAt: number | null;
  /** The epoch of mine that a relay took last. */
  readonly sentEpochId: Hex | null;
  /** The friend said hello again without that epoch, for example after losing a phone. */
  readonly lostCircle: boolean;
  /** The newest circle the friend gave me. */
  readonly grant: CircleGrant | null;
  /** How many friends the friend has, as told in the newest hello. */
  readonly friendStep: number | null;
  /** What I told this friend last about the number of mine. */
  readonly sentFriendStep: number | null;
  /** Holds none of my new keys. Comes back only when I accept a new code or add the person again. */
  readonly removed: boolean;
  /** Set together with `removed`. Not even a new code brings the person back. */
  readonly blocked: boolean;
};

export function newFriend(
  known: Pick<Friend, "peer" | "own" | "relays" | "identifier" | "verifiedAt"> & Partial<Pick<Friend, "invite">>,
): Friend {
  return {
    invite: null,
    ...known,
    helloSent: false,
    heardAt: null,
    sentEpochId: null,
    lostCircle: false,
    grant: null,
    friendStep: null,
    sentFriendStep: null,
    removed: false,
    blocked: false,
  };
}

/** Both sides said hello and I can post to the friend's mailbox. */
export function isMutual(friend: Friend): friend is Friend & { readonly grant: CircleGrant } {
  return friend.helloSent && friend.heardAt !== null && friend.grant !== null && !friend.removed;
}

/** What to send now. Run it after every change and after every sync. `step` is the `friendStep` of my mutual friends. */
export function friendMessagesDue(friend: Friend, current: Epoch, step: number | null = null): ("hello" | "circle")[] {
  if (friend.removed) return [];
  const hasNews = isMutual(friend) && friend.sentFriendStep !== step;
  const hello = friend.helloSent && !hasNews ? [] : (["hello"] as const);
  const outdated = friend.sentEpochId !== current.id || friend.lostCircle;
  // Whoever made the code gets my circle anyway. Together with the first hello, their app has to run only once.
  const mayHoldCircle = friend.heardAt !== null || friend.invite !== null;
  return [...hello, ...(outdated && mayHoldCircle ? (["circle"] as const) : [])];
}

/** Call it once a relay accepted the message. `step` is the one in the hello. */
export function markSent(friend: Friend, message: "hello" | "circle", current: Epoch, step: number | null = null): Friend {
  return message === "hello"
    ? { ...friend, helloSent: true, sentFriendStep: step }
    : { ...friend, sentEpochId: current.id, lostCircle: false };
}

/**
 * True after all my relays changed, and when someone I removed may hold the current epoch. That covers a plain
 * removal, and also a second device that sent an epoch before it learned about the removal. `sentTo` are the peers
 * recorded for the current epoch before each circle message.
 */
export function needsNewEpoch(
  friends: readonly Friend[],
  current: OwnEpoch,
  sentTo: ReadonlySet<Hex>,
  myRelays: readonly RelayUrl[],
): boolean {
  return !isReachable(current, myRelays) || hasLeaked(friends, sentTo);
}

function hasLeaked(friends: readonly Friend[], sentTo: ReadonlySet<Hex>): boolean {
  return friends.some(({ removed, peer }) => removed && sentTo.has(peer));
}

/**
 * The epochs to read, current one first. Friends post to an older one until they get the new one, and what they posted
 * there lives on. An epoch that a removed person holds is over at once, because that person could post to it too.
 */
export function epochsToRead(
  epochs: readonly OwnEpoch[],
  friends: readonly Friend[],
  sentTo: (epochId: Hex) => ReadonlySet<Hex>,
  now: number,
): OwnEpoch[] {
  const sorted = newestFirst(epochs);
  return sorted.filter(({ id }, i) => {
    const next = sorted[i - 1];
    return !next || (next.time + POINTER_LIFETIME > now && !hasLeaked(friends, sentTo(id)));
  });
}

/** `inbox` is my key that received the message, here and in `receiveGrant`. */
export function receiveHello(friend: Friend, inbox: OwnKey, hello: Hello, sentAt: number): Friend {
  if (friend.removed || friend.own !== inbox || (friend.heardAt !== null && sentAt < friend.heardAt)) return friend;
  // Read already, but maybe by a version that did not know about steps.
  if (sentAt === friend.heardAt) return friend.friendStep === null && hello.friendStep !== null ? { ...friend, friendStep: hello.friendStep } : friend;
  return { ...friend, relays: hello.relays, heardAt: sentAt, lostCircle: hello.holds !== friend.sentEpochId, friendStep: hello.friendStep };
}

/** A circle also counts as a hello, because the two can arrive in any order. */
export function receiveGrant(friend: Friend, inbox: OwnKey, grant: CircleGrant, sentAt: number): Friend {
  const known = friend.grant?.epoch;
  if (friend.removed || friend.own !== inbox || (known && currentEpoch([known, grant.epoch]) === known)) return friend;
  return { ...friend, grant, heardAt: friend.heardAt ?? sentAt };
}

export type Verdict =
  /** Already a friend, or someone I said hello to. */
  | { readonly type: "friend"; readonly friend: Friend }
  | { readonly type: "contact"; readonly identifier: Identifier; readonly verifiedAt: number }
  /**
   * The identifier belongs to a friend who used another key so far. Ask before replacing it, because the SIM may be
   * stolen. To replace it, mark the old friend as removed and add a new one.
   */
  | { readonly type: "new key"; readonly friend: Friend; readonly verifiedAt: number }
  /** Scanned my QR code, which counts as consent. A late one needs a question, because the code may have been copied. */
  | { readonly type: "invited"; readonly name: string | null; readonly isLate: boolean }
  /** Nobody I know. Keep a hello and judge it again when contacts change. */
  | { readonly type: "stranger" }
  /** Show nothing and send nothing. */
  | { readonly type: "ignore" };

export type FriendContext = {
  /** Also the removed and the blocked ones. */
  readonly friends: readonly Friend[];
  /** Saved contacts by discovery hash. */
  readonly contacts: ReadonlyMap<Hex, Identifier>;
  readonly tokens: readonly Token[];
};

/** Judges a key that the verifier attested, found in a discovery event. */
export function judgeContact(
  { pubkey, hash, verifiedAt }: Pick<Attestation, "pubkey" | "hash" | "verifiedAt">,
  context: FriendContext,
): Verdict {
  const known = judgeKey(pubkey, [hash], context);
  if (known) return known;
  const identifier = context.contacts.get(hash);
  if (!identifier) return { type: "stranger" };
  const same = context.friends.filter((friend) => friend.identifier === identifier);
  const previous = same.find(({ removed }) => !removed);
  const isRemoved = context.friends.some(({ peer, removed }) => peer === pubkey && removed) || (!previous && same.length > 0);
  if (isRemoved) return { type: "ignore" };
  if (!previous || previous.heardAt === null) return { type: "contact", identifier, verifiedAt };
  return verifiedAt > (previous.verifiedAt ?? 0)
    ? { type: "new key", friend: previous, verifiedAt }
    : { type: "ignore" };
}

/**
 * `inbox` is my key that received the hello. `attestations` are the verified ones from the hello. Those for another
 * key are ignored.
 */
export function judgeHello(
  from: Hex,
  inbox: OwnKey,
  hello: Hello,
  attestations: readonly Attestation[],
  { friends, ...others }: FriendContext,
  now: number,
): Verdict {
  const elsewhere = friends.find(({ peer, own }) => peer === from && own !== inbox);
  if (elsewhere && (elsewhere.removed || elsewhere.heardAt !== null)) return { type: "ignore" };
  // We found each other through different identifiers and I only said hello. The key the friend knows wins.
  const context = { ...others, friends: friends.filter((friend) => friend !== elsewhere) };
  const own = attestations.filter(({ pubkey }) => pubkey === from);
  const hashes = own.map(({ hash }) => hash);
  const known = judgeKey(from, hashes, context);
  if (known) return known;
  // The person who used a token may send the same hello again. Nobody else can, and nobody comes back with it after a removal.
  const isRemoved = context.friends.some(({ peer }) => peer === from);
  const token = context.tokens.find((mine) => mine.token === hello.token && (mine.usedBy === null || (mine.usedBy === from && !isRemoved)));
  if (token && inbox === "qr") {
    return { type: "invited", name: hello.name, isLate: token.usedBy === null && now >= token.expiresAt };
  }
  const verdicts = own.map((attestation) => judgeContact(attestation, context));
  return verdicts.find(({ type }) => type !== "stranger") ?? { type: "stranger" };
}

/** Null for somebody new and for somebody I removed. */
function judgeKey(pubkey: Hex, hashes: readonly Hex[], { friends, contacts }: FriendContext): Verdict | null {
  const identifiers = hashes.map((hash) => contacts.get(hash));
  const isSame = ({ peer, identifier }: Friend) => peer === pubkey || (identifier !== null && identifiers.includes(identifier));
  if (friends.some((friend) => friend.blocked && isSame(friend))) return { type: "ignore" };
  const friend = friends.find(({ peer, removed }) => peer === pubkey && !removed);
  return friend ? { type: "friend", friend } : null;
}

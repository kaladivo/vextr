import { macOf, sameMac, type EpochKeys } from "./circle";
import type { Epoch, OwnEpoch } from "./epoch";
import { findTag, parseEvent, tagValue, tagValues, type EventTemplate, type NostrEvent, type Rumor } from "./event";
import { KIND } from "./kinds";
import { MAX_NAME } from "./link";
import type { RelayUrl } from "./net/url";
import { conversationKey } from "./nip44";
import { check, parsed, readHex, readIntText, readJson, readOneOf, readText } from "./parse";
import { bytesToHex, hexToBytes, type Hex, type KeyPair, type Secp } from "./secp";
import { optionalTag, readRelays, relayTags } from "./tags";
import { wrapRumor, type WrapOptions } from "./wrap";

/** "I would like to be friends." Never contains my phone number, my npub or an epoch id of mine. */
export type Hello = {
  readonly type: "hello";
  /** Where I read this inbox. */
  readonly relays: readonly RelayUrl[];
  /** Not verified yet. Pass each one to `parseAttestation`. */
  readonly attestations: readonly NostrEvent[];
  /** From a scanned QR code. */
  readonly token: Hex | null;
  /** Only sent together with a token. */
  readonly name: string | null;
  /** The epoch of the receiver that the sender holds. A device that lost its data sends null and gets the circle again. */
  readonly holds: Hex | null;
  /** How many friends the sender has, from `friendStep`. Only mutual friends are told. */
  readonly friendStep: number | null;
};

/** Counts are told in steps, so that one friend more or less does not show. */
const FRIEND_STEPS = [50, 20, 10, 5];

/** The step a number of friends reaches. Null below the first one, where the count would show who posted an offer. */
export const friendStep = (friends: number): number | null => FRIEND_STEPS.find((step) => friends >= step) ?? null;

/** Gives the receiver my friend circle and the address of my mailbox. */
export type CircleGrant = {
  readonly type: "circle";
  readonly epoch: Epoch;
  /** `friendCircle` makes the circle from it and the mailbox. */
  readonly seed: Uint8Array;
  readonly mailbox: Hex;
  /** Shows that the mailbox belongs to the sender. Without it, a friend could pass off somebody else's as their own. */
  readonly proof: Hex;
  /** Where the circle and the mailbox are read. */
  readonly relays: readonly RelayUrl[];
};

export type FriendMessage = Hello | CircleGrant;

const ID_BYTES = 16;

/** `from` is my discovery key named by `Friend.own`, `to` is `Friend.peer`. */
export function circleGrant(
  secp: Secp,
  { id, time, relays }: OwnEpoch,
  { seed, mailbox }: EpochKeys,
  { from, to }: { readonly from: Hex; readonly to: Hex },
): CircleGrant {
  const proof = grantProof(conversationKey(secp, mailbox, to), from, to);
  return { type: "circle", epoch: { id, time }, seed, mailbox: mailbox.pk, proof, relays };
}

/** The key is shared by the mailbox and the receiver, so the proof convinces the receiver and nobody else. */
function grantProof(sharedKey: Uint8Array, from: Hex, to: Hex): Hex {
  return macOf(sharedKey, [from, to], "grant");
}

/** `author` is my discovery key named by `Friend.own`, `to` is `Friend.peer`. */
export function friendWrap(secp: Secp, message: FriendMessage, options: WrapOptions): NostrEvent {
  const { rumor, wrap } = wrapRumor(secp, friendTemplate(message, options.now), options);
  check(readFriendMessage(rumor) !== null, "friend message");
  return wrap;
}

export function friendTemplate(message: FriendMessage, now: number): EventTemplate {
  const tags =
    message.type === "hello"
      ? [
          ...message.attestations.map((attestation) => ["attestation", JSON.stringify(attestation)]),
          ...(message.token ? [["token", message.token]] : []),
          ...(message.name ? [["name", message.name]] : []),
          ...(message.holds ? [["holds", message.holds]] : []),
          ...(message.friendStep ? [["friends", String(message.friendStep)]] : []),
        ]
      : [
          ["epoch", message.epoch.id, String(message.epoch.time)],
          ["seed", bytesToHex(message.seed)],
          ["mailbox", message.mailbox],
          ["proof", message.proof],
        ];
  return {
    kind: KIND.friend,
    created_at: now,
    tags: [["type", message.type], ...tags, ...relayTags(message.relays)],
    content: "",
  };
}

/** `inbox` is the discovery key that received the message. Null also for a circle that is not the sender's. */
export function parseFriendMessage(secp: Secp, rumor: Rumor, inbox: KeyPair): FriendMessage | null {
  const message = readFriendMessage(rumor);
  if (message?.type !== "circle") return message;
  const expected = parsed(() =>
    grantProof(conversationKey(secp, inbox, message.mailbox), rumor.pubkey, inbox.pk),
  );
  return expected !== null && sameMac(message.proof, expected) ? message : null;
}

function readFriendMessage(rumor: Rumor): FriendMessage | null {
  if (rumor.kind !== KIND.friend) return null;
  return parsed(() => {
    const type = readOneOf(tagValue(rumor, "type"), "type", ["hello", "circle"]);
    return type === "hello" ? readHello(rumor) : readGrant(rumor);
  });
}

function readHello(rumor: Rumor): Hello {
  return {
    type: "hello",
    relays: readRelays(rumor),
    attestations: tagValues(rumor, "attestation").flatMap((json) => parseEvent(readJson(json, "attestation")) ?? []),
    token: optionalTag(rumor, "token", (value) => readHex(value, "token", ID_BYTES)),
    name: optionalTag(rumor, "name", (value) => readText(value, "name", MAX_NAME)),
    holds: optionalTag(rumor, "holds", (value) => readHex(value, "holds", ID_BYTES)),
    friendStep: optionalTag(rumor, "friends", (value) => friendStep(readIntText(value, "friends"))),
  };
}

function readGrant(rumor: Rumor): CircleGrant {
  const [, id, time] = findTag(rumor, "epoch") ?? [];
  return {
    type: "circle",
    epoch: { id: readHex(id, "epoch", ID_BYTES), time: readIntText(time, "epoch time") },
    seed: hexToBytes(readHex(tagValue(rumor, "seed"), "seed")),
    mailbox: readHex(tagValue(rumor, "mailbox"), "mailbox"),
    proof: readHex(tagValue(rumor, "proof"), "proof"),
    relays: readRelays(rumor),
  };
}

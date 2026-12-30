import { extract } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, randomBytes } from "@noble/hashes/utils.js";
import {
  type EventTemplate,
  getEventHash,
  type NostrEvent,
  nip44,
  type UnsignedEvent,
} from "nostr-tools";
import type { Secp } from "../types";

// NIP-59 over a Secp, complete enough to measure and cross-check. The app uses the one in @vextr/core.

type Rumor = UnsignedEvent & { id: string };

const NIP44_SALT = new TextEncoder().encode("nip44-v2");
const now = () => Math.floor(Date.now() / 1000);

const conversationKey = (secp: Secp, sk: Uint8Array, pk: Uint8Array) =>
  extract(sha256, secp.sharedX(sk, pk), NIP44_SALT);

const finalize = (
  secp: Secp,
  template: EventTemplate,
  sk: Uint8Array,
): NostrEvent => {
  const unsigned = { ...template, pubkey: bytesToHex(secp.publicKey(sk)) };
  const id = getEventHash(unsigned);
  return { ...unsigned, id, sig: bytesToHex(secp.sign(hexToBytes(id), sk)) };
};

const assertSigned = (secp: Secp, event: NostrEvent) => {
  const id = getEventHash(event);
  const valid =
    id === event.id &&
    secp.verify(
      hexToBytes(event.sig),
      hexToBytes(id),
      hexToBytes(event.pubkey),
    );
  if (!valid) throw new Error("invalid event signature");
};

export const wrap = (
  secp: Secp,
  content: string,
  senderSk: Uint8Array,
  receiverPk: Uint8Array,
): NostrEvent => {
  const unsigned: UnsignedEvent = {
    kind: 14,
    created_at: now(),
    tags: [["p", bytesToHex(receiverPk)]],
    content,
    pubkey: bytesToHex(secp.publicKey(senderSk)),
  };
  const rumor: Rumor = { ...unsigned, id: getEventHash(unsigned) };
  const seal = finalize(
    secp,
    {
      kind: 13,
      created_at: now(),
      tags: [],
      content: nip44.encrypt(
        JSON.stringify(rumor),
        conversationKey(secp, senderSk, receiverPk),
      ),
    },
    senderSk,
  );
  const wrapSk = randomBytes(32);
  return finalize(
    secp,
    {
      kind: 1059,
      created_at: now(),
      tags: [["p", bytesToHex(receiverPk)]],
      content: nip44.encrypt(
        JSON.stringify(seal),
        conversationKey(secp, wrapSk, receiverPk),
      ),
    },
    wrapSk,
  );
};

export const unwrap = (
  secp: Secp,
  event: NostrEvent,
  receiverSk: Uint8Array,
): Rumor => {
  const open = (sealed: NostrEvent) =>
    JSON.parse(
      nip44.decrypt(
        sealed.content,
        conversationKey(secp, receiverSk, hexToBytes(sealed.pubkey)),
      ),
    );
  assertSigned(secp, event);
  const seal: NostrEvent = open(event);
  assertSigned(secp, seal);
  const rumor: Rumor = open(seal);
  if (rumor.pubkey !== seal.pubkey) throw new Error("rumor has another author");
  return rumor;
};

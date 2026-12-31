import { base64urlnopad } from "@scure/base";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import type { RelayUrl } from "./net/url";
import { check, Invalid, parsed, readArray, readHex, readInt, readJson, readText } from "./parse";
import { bytesToHex, hexToBytes, randomBytes, type Hex } from "./secp";
import { readRelayList } from "./tags";
import { DAY } from "./time";

/** Long enough for a link that is sent to somebody far away. */
const TOKEN_LIFETIME = DAY;
const TOKEN_BYTES = 16;
export const MAX_NAME = 60;

/** Shown as a QR code to someone standing next to me. */
export type FriendInvite = {
  readonly type: "friend";
  readonly pubkey: Hex;
  readonly name: string;
  readonly token: Hex;
  readonly expiresAt: number;
  readonly relays: readonly RelayUrl[];
};

/** Anyone who has it is a member of the club. */
export type ClubInvite = {
  readonly type: "club";
  readonly secret: Uint8Array;
  readonly name: string;
  readonly relays: readonly RelayUrl[];
};

export type Invite = FriendInvite | ClubInvite;

/** The inviter's record of a QR code. Keep it for a month, because a hello can arrive long after it was sent. */
export type Token = { readonly token: Hex; readonly expiresAt: number; readonly usedBy: Hex | null };

export function newFriendInvite(
  pubkey: Hex,
  name: string,
  relays: readonly RelayUrl[],
  now: number,
): { readonly invite: FriendInvite; readonly token: Token } {
  const token = bytesToHex(randomBytes(TOKEN_BYTES));
  const expiresAt = now + TOKEN_LIFETIME;
  return {
    invite: { type: "friend", pubkey, name, token, expiresAt, relays },
    token: { token, expiresAt, usedBy: null },
  };
}

/** `vextr:friend/<payload>`, for QR codes and phones that have the app. */
export function toAppLink(invite: Invite): string {
  return `vextr:${invite.type}/${encodePayload(invite)}`;
}

/** Works without the app. The payload sits in the fragment, which browsers do not send to the server. */
export function toWebLink(invite: Invite, webApp: string): string {
  return `${webApp.replace(/\/+$/, "")}/${invite.type}#${encodePayload(invite)}`;
}

/** Reads both forms, from any host. Null when it is not a valid invite. Check `expiresAt` of a friend invite separately. */
export function parseLink(text: string): Invite | null {
  const [, type, payload] =
    /^(?:vextr:(?:\/\/)?|https?:\/\/[^?#\s]+\/)(friend|club)[/#]([A-Za-z0-9_-]+)$/.exec(text.trim()) ?? [];
  if (!payload) return null;
  return parsed(() => (type === "friend" ? readFriendInvite(payload) : readClubInvite(payload)));
}

function encodePayload(invite: Invite): string {
  const { name, relays } = invite;
  const fields =
    invite.type === "friend"
      ? [encodeHex(invite.pubkey), encodeHex(invite.token), invite.expiresAt, name, relays]
      : [base64urlnopad.encode(invite.secret), name, relays];
  return base64urlnopad.encode(utf8ToBytes(JSON.stringify(fields)));
}

function readFriendInvite(payload: string): FriendInvite {
  const [pubkey, token, expiresAt, name, relays] = readPayload(payload);
  return {
    type: "friend",
    pubkey: readHex(bytesToHex(decodeBase64(pubkey)), "pubkey"),
    token: readHex(bytesToHex(decodeBase64(token)), "token", TOKEN_BYTES),
    expiresAt: readInt(expiresAt, "expiry"),
    name: readText(name, "name", MAX_NAME),
    relays: readRelayList(readList(relays, "relays")),
  };
}

function readClubInvite(payload: string): ClubInvite {
  const [encoded, name, relays] = readPayload(payload);
  const secret = decodeBase64(encoded);
  check(secret.length === 32, "secret");
  return { type: "club", secret, name: readText(name, "name", MAX_NAME), relays: readRelayList(readList(relays, "relays")) };
}

function readPayload(payload: string): unknown[] {
  return readList(readJson(new TextDecoder().decode(decodeBase64(payload)), "payload"), "payload");
}

function readList(value: unknown, what: string): unknown[] {
  return readArray(value, what, (item) => item, 5);
}

function encodeHex(hex: Hex): string {
  return base64urlnopad.encode(hexToBytes(hex));
}

function decodeBase64(value: unknown): Uint8Array {
  try {
    return base64urlnopad.decode(readText(value, "base64", 2000));
  } catch {
    throw new Invalid("base64");
  }
}

import type {
  Audience,
  ChatMessage,
  Friend,
  Hex,
  Identifier,
  MediaFile,
  Month,
  NostrEvent,
  Offer,
  OfferVersion,
  OwnKey,
  RelayUrl,
  ReportReason,
  RequestRoute,
  Rumor,
  TargetType,
} from "@vextr/core";
import { base64urlnopad } from "@scure/base";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import type { OfferDraft } from "@/model/drafts";
import { flag, json, maybe, number, text, type Columns, type RawRow, type Row } from "./columns";
import type { Database } from "./database";
import { createTable, type Table } from "./table";

/** The circle of a friend with the seed as hex, because rows hold only JSON. */
export type StoredGrant = Omit<NonNullable<Friend["grant"]>, "seed"> & { readonly seed: Hex };
/** By the public key of the server, because a domain can get another owner. Hashes are named by `hashNameOf`. */
export type ByServer = Readonly<Record<string, string>>;
/** How somebody is connected to me. Names are looked up when it is shown. */
export type StoredRoute = RequestRoute | { readonly via: "own number" };
/** The owner is left out when it is the same key. */
export type StoredTarget = readonly [type: TargetType, pubkey: Hex, owner?: Hex];
/** The time of my last discovery event for an identifier, the relays that may hold it, and which confirmation a relay took. */
export type Announced = { readonly at: number; readonly relays: readonly RelayUrl[]; readonly verifiedAt?: number | undefined };
export type StoredBody = { readonly sk: Hex; readonly pk: Hex; readonly relays: readonly RelayUrl[]; readonly expiresAt: number };

/** `key` is the one of the reporter for that month. */
export type StoredReport = { readonly key: Hex; readonly month: Month; readonly reason: ReportReason; readonly at: number };

/**
 * Tables that sync between the devices of an account. Evolu keeps the whole history of them on its relays, so what grows
 * with every offer of others stays out. A column is what one device can change without undoing the work of another.
 */
const SYNCED = {
  setting: { key: text(), value: json<unknown>() },
  /** My phone numbers and my npub. */
  identity: {
    identifier: text<Identifier>(),
    attestation: maybe(json<NostrEvent>()),
    outputs: maybe(json<ByServer>()),
    announced: maybe(json<Announced>()),
    removed: maybe(flag()),
  },
  /** People from the address book and chosen follows. `outputs` are what the directories answered, `hashes` what the verifier did. */
  contact: {
    identifier: text<Identifier>(),
    name: text(),
    leftOut: maybe(flag()),
    outputs: maybe(json<ByServer>()),
    hashes: maybe(json<ByServer>()),
  },
  epoch: { epochId: text(), time: number(), relays: json<readonly RelayUrl[]>(), retired: maybe(flag()) },
  /** Who may hold an epoch of mine. Written before the circle is sent. */
  grantee: { epochId: text(), peer: text() },
  /** `name` is mine for this person. */
  friend: {
    peer: text(),
    own: text<OwnKey>(),
    relays: json<readonly RelayUrl[]>(),
    identifier: maybe(text<Identifier>()),
    verifiedAt: maybe(number()),
    invite: maybe(json<NonNullable<Friend["invite"]>>()),
    helloSent: maybe(flag()),
    /** The time in my last message to this friend, who ignores one that is not newer. */
    saidAt: maybe(number()),
    heardAt: maybe(number()),
    sentEpochId: maybe(text()),
    lostCircle: maybe(flag()),
    grant: maybe(json<StoredGrant>()),
    friendStep: maybe(number()),
    sentFriendStep: maybe(number()),
    removed: maybe(flag()),
    blocked: maybe(flag()),
    name: maybe(text()),
    leftOut: maybe(flag()),
  },
  token: { token: text(), name: text(), expiresAt: number() },
  /** The earliest one wins when two devices disagree. */
  tokenUse: { token: text(), peer: text(), sentAt: number() },
  /** A person whose question I answered with no. */
  refusal: { peer: text() },
  /** Every version of my offers is a row, so that my devices pick the winner like all readers do. */
  offer: { offerId: text(), offer: json<Offer>(), audience: json<Audience>() },
  generation: { offerId: text(), generationId: text(), time: number(), relays: json<readonly RelayUrl[]>() },
  /** Pointers that are sent together. Written before sending. */
  batch: { offerId: text(), generationId: text(), at: number(), targets: json<readonly StoredTarget[]>() },
  /** Which targets of a batch a relay took: one bit each, as hex. One row per device. */
  receipt: { batch: text(), relay: text(), marks: text() },
  /** Bodies a relay took, by `doneKey`. */
  posted: { key: text(), offerId: text(), at: number() },
  /** `offer` and `request` are the two keys, `snapshot` is the offer as it was when the chat began. */
  chat: {
    offer: text(),
    request: text(),
    snapshot: json<Offer>(),
    relays: json<readonly RelayUrl[]>(),
    routes: json<readonly StoredRoute[]>(),
    readUpTo: maybe(number()),
    doneTrade: maybe(text()),
    blocked: maybe(flag()),
  },
  /** `sent`: a relay took this message of mine. `uploaded`: a server has its picture, so any of my devices can send it. */
  message: { chat: text(), message: json<ChatMessage>(), sent: maybe(flag()), uploaded: maybe(flag()) },
  club: {
    secret: text(),
    name: text(),
    relays: json<readonly RelayUrl[]>(),
    left: maybe(flag()),
  },
  /** What I did with offers of others, by offer key. */
  mark: { offer: text(), saved: maybe(flag()), hidden: maybe(flag()), reported: maybe(flag()) },
  hiddenCircle: { route: json<StoredRoute>(), hidden: flag() },
} as const satisfies Record<string, Columns>;

/** Tables of this device. Everything in them can be loaded again from relays, or is worth nothing elsewhere. */
const LOCAL = {
  /** A setting that belongs to the device. */
  _value: { key: text(), value: json<unknown>() },
  /** Profile pictures from Nostr, only for contacts saved here. */
  _profile: { url: text() },
  /** One valid pointer. `circle` is the key it came to. */
  _arrival: { offer: text(), circle: text(), body: json<StoredBody>(), sentAt: number() },
  /** `StoredOffer` of the core library. `seenAt` is when this device got it. `reports` have a valid pass. */
  _version: {
    offer: text(),
    version: maybe(json<OfferVersion>()),
    replaced: json<readonly Hex[]>(),
    forgetAt: number(),
    seenAt: number(),
    reports: maybe(json<readonly StoredReport[]>()),
  },
  /** Reports of mine that still have to go out, after `at`. `told` are the bodies whose readers have it. */
  _report: { offer: text(), reason: text<ReportReason>(), at: number(), told: json<readonly Hex[]>() },
  /** The newest message of each kind from each person. Kept, because a stranger can become a contact. */
  _hello: { inbox: text<OwnKey>(), rumor: json<Rumor>() },
  _wrap: { at: number() },
  _cursor: { relay: text(), key: text(), at: number(), missingBefore: maybe(number()) },
  _draft: { draft: json<OfferDraft>() },
  /** What I typed in a chat and have not sent. The id is the one of the chat. */
  _unsent: { text: text() },
  /** Pictures this device added, as data URIs, until servers have them. `uploads` are those that do, `refused` those that never will. */
  _picture: { file: json<MediaFile>(), uri: text(), uploads: json<readonly string[]>(), refused: maybe(json<readonly string[]>()) },
  /** Pictures of mine that nobody needs any more since `at`. `servers` are those that still have to delete it. */
  _discarded: { hash: text(), servers: json<readonly string[]>(), at: number() },
} as const satisfies Record<string, Columns>;

export type StoredPicture = { readonly uri: string; readonly width: number; readonly height: number; readonly blurhash: string | null };

export const COLUMNS = { ...SYNCED, ...LOCAL };
export type TableName = keyof typeof COLUMNS;
export type RowOf<Name extends TableName> = Row<(typeof COLUMNS)[Name]>;
export type Tables = { readonly [Name in TableName]: Table<(typeof COLUMNS)[Name]> };

const NAMES = Object.keys(COLUMNS) as readonly TableName[];

export function createTables(database: () => Database): Tables {
  return Object.fromEntries(NAMES.map((name) => [name, createTable(name, COLUMNS[name] as Columns, database)])) as unknown as Tables;
}

export async function loadTables(tables: Tables, database: Database): Promise<void> {
  const receive = (name: string, rows: readonly RawRow[]) => tables[name as TableName].receive(rows);
  database.onChanges(receive);
  await Promise.all(NAMES.map(async (name) => receive(name, await database.load(name))));
}

export function clearTables(tables: Tables): void {
  for (const name of NAMES) tables[name].clear();
}

/** The same parts give the same row on every device. 16 bytes as base64url, the form of an Evolu id. */
export function rowId(...parts: readonly string[]): string {
  return base64urlnopad.encode(sha256(utf8ToBytes(parts.join("\n"))).slice(0, 16));
}

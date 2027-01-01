import { findTag, tagValue, tagValues, type EventTemplate, type Rumor, type Tag } from "./event";
import { KIND } from "./kinds";
import { fileTags, readFile, type MediaFile } from "./media";
import { readCurrency, readDecimal, type Money } from "./money";
import type { RelayUrl } from "./net/url";
import { OFFER_LIMITS, readPayments, type Payment } from "./offer";
import { check, parsed, readHex, readIntText, readOneOf, readText } from "./parse";
import { FRIEND_PROOF_BYTES, FRIEND_PROOFS, MAX_CIRCLE_PROOFS, type CircleProof, type RequestProof } from "./request";
import { REVEAL_FIELDS, readReveal, revealTags, type Reveal, type RevealField } from "./reveal";
import type { Hex } from "./secp";
import { listTag, optionalTag, readRelays, relayTags } from "./tags";

export const MAX_TEXT = 5000;

/** The whole agreement. The id of its message names it, so an approval can never mean other terms. */
export type Trade = {
  /** Satoshi, for a bitcoin trade. */
  readonly sats: number | null;
  readonly price: Money | null;
  /** Price of one bitcoin the two sides agreed on. */
  readonly rate: Money | null;
  readonly place: string | null;
  readonly time: number | null;
  /** How it is paid. For bitcoin also how the bitcoin is sent. */
  readonly payments: readonly Payment[];
};

/** `re` is the id of the message this one answers. */
export type ChatContent =
  | { readonly type: "text"; readonly text: string; readonly re: Hex | null }
  | { readonly type: "file"; readonly file: MediaFile }
  | { readonly type: "reaction"; readonly re: Hex; readonly emoji: string }
  /** Messages of one kind, see `kindOf`. */
  | { readonly type: "delete"; readonly ids: readonly Hex[]; readonly kind: number }
  | {
      readonly type: "request";
      readonly text: string;
      readonly relays: readonly RelayUrl[];
      readonly proof: RequestProof;
    }
  | { readonly type: "accept" | "cancel" | "leave"; readonly re: Hex }
  /** `reason` may be empty. */
  | { readonly type: "decline"; readonly re: Hex; readonly reason: string }
  /** `n` comes from `ChatState.nextTrade`, `re` names the request. */
  | { readonly type: "trade"; readonly re: Hex; readonly n: number; readonly trade: Trade }
  | { readonly type: "trade-ok"; readonly re: Hex }
  | { readonly type: "reveal-ask"; readonly re: Hex; readonly fields: readonly RevealField[] }
  | { readonly type: "reveal-ok"; readonly re: Hex; readonly reveal: Reveal }
  | { readonly type: "reveal-no"; readonly re: Hex };

export type ChatMessage<C extends ChatContent = ChatContent> = C & {
  readonly id: Hex;
  readonly from: Hex;
  readonly at: number;
};

/** The two keys of a chat: the offer key and the request key made for it. */
export type ChatPair = { readonly offer: Hex; readonly request: Hex };

const CONTROL_TYPES = [
  "request",
  "accept",
  "decline",
  "cancel",
  "leave",
  "trade",
  "trade-ok",
  "reveal-ask",
  "reveal-ok",
  "reveal-no",
] as const;

/** `at` comes from `nextMessageTime`. */
export function chatTemplate(content: ChatContent, to: Hex, at: number): EventTemplate {
  const { kind, tags, text } = encode(content);
  return { kind, created_at: at, tags: [["p", to], ...tags], content: text };
}

function encode(content: ChatContent): { kind: number; tags: Tag[]; text: string } {
  const control = (tags: Tag[], text = "") => ({ kind: KIND.control, tags: [["type", content.type], ...tags], text });
  switch (content.type) {
    case "text":
      return { kind: KIND.text, tags: content.re ? [["e", content.re]] : [], text: content.text };
    case "file":
      return { kind: KIND.file, tags: fileTags(content.file), text: content.file.urls[0] ?? "" };
    case "reaction":
      return { kind: KIND.reaction, tags: [["e", content.re]], text: content.emoji };
    case "delete":
      return { kind: KIND.delete, tags: [...content.ids.map((id) => ["e", id]), ["k", String(content.kind)]], text: "" };
    case "request":
      return control([...relayTags(content.relays), ...proofTags(content.proof)], content.text);
    case "decline":
      return control([["e", content.re]], content.reason);
    case "trade":
      return control([["e", content.re], ["n", String(content.n)], ...tradeTags(content.trade)]);
    case "reveal-ask":
      return control([["e", content.re], ...content.fields.map((field) => ["field", field])]);
    case "reveal-ok":
      return control([["e", content.re], ...revealTags(content.reveal)]);
    default:
      return control([["e", content.re]]);
  }
}

export const kindOf = (content: ChatContent) => encode(content).kind;

/** Null when the rumor is not a valid message between these two keys. */
export function parseChatMessage(rumor: Rumor, { offer, request }: ChatPair): ChatMessage | null {
  const from = rumor.pubkey;
  const to = tagValue(rumor, "p");
  const between = (from === offer && to === request) || (from === request && to === offer);
  if (!between) return null;
  return parsed(() => ({ ...decode(rumor), id: rumor.id, from, at: rumor.created_at }));
}

function decode(rumor: Rumor): ChatContent {
  const e = tagValue(rumor, "e");
  switch (rumor.kind) {
    case KIND.text:
      return { type: "text", text: readBody(rumor), re: e === undefined ? null : readHex(e, "e") };
    case KIND.file:
      return { type: "file", file: readFile(rumor.content, rumor.tags) };
    case KIND.reaction:
      return { type: "reaction", re: readHex(e, "e"), emoji: readText(rumor.content, "emoji", 32) };
    case KIND.delete:
      return { type: "delete", ids: tagValues(rumor, "e").map((id) => readHex(id, "e")), kind: readIntText(tagValue(rumor, "k"), "k") };
    default:
      check(rumor.kind === KIND.control, "kind");
      return decodeControl(rumor);
  }
}

function decodeControl(rumor: Rumor): ChatContent {
  const type = readOneOf(tagValue(rumor, "type"), "type", CONTROL_TYPES);
  if (type === "request") {
    return { type, text: readBody(rumor), relays: readRelays(rumor), proof: readProof(rumor) };
  }
  const re = readHex(tagValue(rumor, "e"), "e");
  switch (type) {
    case "decline":
      return { type, re, reason: readBody(rumor) };
    case "trade":
      return { type, re, n: readIntText(tagValue(rumor, "n"), "n", 1), trade: readTrade(rumor) };
    case "reveal-ask": {
      const fields = tagValues(rumor, "field").map((field) => readOneOf(field, "field", REVEAL_FIELDS));
      check(fields.length > 0, "fields");
      return { type, re, fields: [...new Set(fields)] };
    }
    case "reveal-ok":
      return { type, re, reveal: readReveal(rumor) };
    default:
      return { type, re };
  }
}

function readBody(rumor: Rumor): string {
  return readText(rumor.content, "text", MAX_TEXT);
}

/** What an older version stored. Such a request can still wait to be sent, and it must keep its tags, or its id changes. */
type OldProof = { readonly mac: Hex; readonly circle: CircleProof | null };

function proofTags(proof: RequestProof | OldProof): Tag[] {
  const { circles, friends } = "circles" in proof ? proof : { circles: proof.circle ? [proof.circle] : [], friends: [] };
  return [
    ["proof", proof.mac],
    ...circles.map(({ pubkey, mac }) => ["circle", pubkey, mac]),
    ...(friends.length > 0 ? [["friends", ...friends]] : []),
  ];
}

function readProof(rumor: Rumor): RequestProof {
  const circles = rumor.tags.filter(([name]) => name === "circle").slice(0, MAX_CIRCLE_PROOFS);
  const [, ...friends] = findTag(rumor, "friends") ?? [];
  return {
    mac: readHex(tagValue(rumor, "proof"), "proof"),
    circles: circles.map(([, pubkey, mac]) => ({ pubkey: readHex(pubkey, "circle"), mac: readHex(mac, "circle") })),
    friends: friends.slice(0, FRIEND_PROOFS).map((mac) => readHex(mac, "friends", FRIEND_PROOF_BYTES)),
  };
}

function tradeTags({ sats, price, rate, place, time, payments }: Trade): Tag[] {
  return [
    ...(sats === null ? [] : [["sats", String(sats)]]),
    ...(price ? [["price", price.amount, price.currency]] : []),
    ...(rate ? [["rate", rate.amount, rate.currency]] : []),
    ...(place === null ? [] : [["location", place]]),
    ...(time === null ? [] : [["time", String(time)]]),
    ...listTag("pm", payments),
  ];
}

function readTrade(rumor: Rumor): Trade {
  const money = (name: string): Money | null => {
    const tag = findTag(rumor, name);
    return tag ? { amount: readDecimal(tag[1], name), currency: readCurrency(tag[2]) } : null;
  };
  return {
    sats: optionalTag(rumor, "sats", (value) => readIntText(value, "sats", 1, 2_100_000_000_000_000)),
    price: money("price"),
    rate: money("rate"),
    place: optionalTag(rumor, "location", (value) => readText(value, "place", OFFER_LIMITS.place)),
    time: optionalTag(rumor, "time", (value) => readIntText(value, "time")),
    payments: readPayments(findTag(rumor, "pm")?.slice(1) ?? []),
  };
}

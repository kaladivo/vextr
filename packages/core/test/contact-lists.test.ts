import { expect, test } from "bun:test";
import {
  contactsIn,
  createLocalSigner,
  currentSets,
  isNip44Payload,
  isUnwanted,
  nobleSecp,
  parseEvent,
  parsePrivateTags,
  readName,
  type NostrEvent,
} from "../src/index";
import { verifyEvent } from "../src/event";
import { newKey } from "./net/helpers";
import linkyContacts from "./vectors/linkyContacts.json";

const [a, b] = [newKey().pk, newKey().pk];

/** Written by `PrivateContacts` of Linky at 52a9102: first two contacts, then a withdrawal. The keys are 32 equal bytes. */
test("the lists that Linky publishes", async () => {
  const owner = createLocalSigner(nobleSecp, new Uint8Array(32).fill(7));
  const [full, empty] = linkyContacts.map((event) => parseEvent(event)) as [NostrEvent, NostrEvent];
  const membersOf = async ({ content }: NostrEvent) => contactsIn(parsePrivateTags(await owner.nip44Decrypt(owner.publicKey, content)));
  for (const event of [full, empty]) {
    expect(verifyEvent(nobleSecp, event)).toBe(true);
    expect(isNip44Payload(event.content)).toBe(true);
    expect(isUnwanted(event.tags)).toBe(false);
  }
  expect(await membersOf(full)).toEqual([8, 9].map((byte) => ({ pubkey: nobleSecp.publicKey(new Uint8Array(32).fill(byte)).toHex(), petname: null })));
  expect(await membersOf(empty)).toEqual([]);
  expect(currentSets([empty, full])).toEqual([empty]);
});

test("the newest version of every set counts, and of two from one second the lower id", () => {
  const list = (id: string, created_at: number, d?: string): NostrEvent => ({ id, created_at, kind: d === undefined ? 3 : 30000, pubkey: a, tags: d ? [["d", d]] : [], content: "", sig: "" });
  const lists = [list("c", 5, "x"), list("a", 5, "x"), list("b", 5, "x"), list("0", 4, "x"), list("d", 1, "y"), list("e", 1, ""), list("f", 9)];
  expect(currentSets(lists).map(({ id }) => id)).toEqual(["a", "d", "e"]);
});

test("lists of people somebody avoids", () => {
  for (const name of ["mute", "Muted", "mutelists", "Mute list", "block", "blocklist", "Blocked people", "ignored"]) {
    expect(isUnwanted([["d", name]])).toBe(true);
    expect(isUnwanted([["d", "x"], ["title", name]])).toBe(true);
  }
  for (const name of ["Contacts", "Blockchain friends", "Blocktrainer", "commuters"]) expect(isUnwanted([["title", name]])).toBe(false);
});

test("private tags are foreign text", () => {
  expect(parsePrivateTags(JSON.stringify([["p", a], "p", ["p", 1], [], ["e", b], null]))).toEqual([["p", a], ["e", b]]);
  for (const bad of ["", "nonsense", "{}", "null", '"p"', "[".repeat(100_000), JSON.stringify([["p", a, "x".repeat(200_000)]])]) expect(parsePrivateTags(bad)).toEqual([]);
  expect(contactsIn([["p", a, "", "  Robin  "], ["p", b.toUpperCase(), "", "x".repeat(100)], ["p"], ["p", "npub1x"], ["e", a]])).toEqual([
    { pubkey: a, petname: "Robin" },
    { pubkey: b, petname: "x".repeat(60) },
  ]);
});

test("names are foreign text, too", () => {
  expect(readName(" one\n\n two\u202e\tthree ")).toBe("one two three");
  expect(readName(`${"a".repeat(59)}😀😀`)).toBe(`${"a".repeat(59)}😀`);
  expect(readName("👨‍👩‍👧 שלום")).toBe("👨‍👩‍👧 שלום");
  for (const nothing of ["", "  ", "\u200b\u200b", "\u202e", 5, null, undefined, ["Ana"]]) expect(readName(nothing)).toBeNull();
});

test("only a NIP-44 payload is worth asking a signer", () => {
  for (const other of ["", "[]", "hello".repeat(40), "Zm9v?iv=YmFy", "A".repeat(300), `A${"!".repeat(200)}`]) expect(isNip44Payload(other)).toBe(false);
});

import { expect, test } from "bun:test";
import {
  circleGrant,
  currentEpoch,
  DAY,
  epochKeys,
  epochsToRead,
  friendMessagesDue,
  friendStep,
  type FriendContext,
  inboxRelaysFor,
  isMutual,
  judgeContact,
  judgeHello,
  markSent,
  needsNewEpoch,
  nobleSecp,
  newFriend,
  newFriendInvite,
  parseFriendMessage,
  receiveGrant,
  receiveHello,
  startEpoch,
  type CircleGrant,
  type OwnEpoch,
  type Friend,
  type Hello,
  type OwnKey,
  type Tag,
} from "../src/index";
import { toRumor } from "../src/event";
import { friendCircle } from "../src/circle";
import { friendTemplate } from "../src/friend-message";
import { createDirectory } from "./directory";
import { key, NOW, RELAYS, required } from "./fixtures";

const directory = createDirectory("verify.example.com");
const benNumber = "tel:+420777222222" as const;
const [ben, thief] = [key(2), key(9)];
const epoch: OwnEpoch = startEpoch([], RELAYS, NOW);
const me = key(1);
const attested = directory.attest(ben.pk, benNumber, NOW);

const hello: Hello = {
  type: "hello",
  relays: RELAYS,
  attestations: [attested.event],
  token: null,
  name: null,
  holds: null,
  friendStep: null,
};
const bensRoot = new Uint8Array(16).fill(2);
const grantOf = (time: number, from = ben, root = bensRoot): CircleGrant => {
  const own = { ...startEpoch([], RELAYS, NOW), time };
  return circleGrant(nobleSecp, own, epochKeys(nobleSecp, root, own.id), { from: from.pk, to: me.pk });
};
const friend = newFriend({ peer: ben.pk, own: "qr", relays: RELAYS, identifier: benNumber, verifiedAt: NOW });

test("messages round trip and hide the number", () => {
  for (const message of [hello, { ...hello, token: "ab".repeat(16), name: "Ben", holds: epoch.id, friendStep: 20 }, grantOf(NOW)]) {
    const rumor = toRumor(friendTemplate(message, NOW), ben.pk);
    expect(parseFriendMessage(nobleSecp, rumor, me)).toEqual(message);
    expect(JSON.stringify(rumor)).not.toContain("777222222");
    expect(rumor.tags.some(([name]) => name === "expiration")).toBe(false);
    if (message.type === "hello") expect(rumor.tags.some(([name]) => name === "epoch")).toBe(false);
  }
});

const parse = (tags: readonly Tag[], kind = 1596, from = ben, inbox = me) =>
  parseFriendMessage(nobleSecp, toRumor({ kind, created_at: NOW, tags, content: "" }, from.pk), inbox);

test("broken messages are rejected", () => {
  const { tags } = friendTemplate(grantOf(NOW), NOW);
  expect(parse(tags)).not.toBeNull();
  expect(parse(tags, 14)).toBeNull();
  for (const [name] of tags) expect(parse(tags.filter(([other]) => other !== name))).toBeNull();
  // Not a point on the curve.
  expect(parse(tags.map((tag) => (tag[0] === "mailbox" ? ["mailbox", "f".repeat(64)] : tag)))).toBeNull();
});

test("nobody can pass off the circle of somebody else", () => {
  const { tags } = friendTemplate(grantOf(NOW), NOW);
  // The thief forwards what Ben sent me, and sends me what Ben sent to somebody else.
  expect(parse(tags, 1596, thief)).toBeNull();
  expect(parse(tags, 1596, ben, key(3))).toBeNull();
  // With a mailbox of the thief's own, the same seed makes another circle than Ben's.
  const { seed, mailbox } = grantOf(NOW);
  const own = grantOf(NOW, thief, new Uint8Array(16).fill(9));
  expect(friendCircle(nobleSecp, seed, own.mailbox).key.pk).not.toBe(friendCircle(nobleSecp, seed, mailbox).key.pk);
});

test("a circle goes out only after both hellos, in either order", () => {
  expect(friendMessagesDue(friend, epoch)).toEqual(["hello"]);
  const said = markSent(friend, "hello", epoch);
  expect(friendMessagesDue(said, epoch)).toEqual([]);
  const both = receiveHello(said, "qr", hello, NOW);
  expect(friendMessagesDue(both, epoch)).toEqual(["circle"]);
  expect(isMutual(both)).toBe(false);
  const heardFirst = receiveHello(friend, "qr", hello, NOW);
  expect(friendMessagesDue(heardFirst, epoch)).toEqual(["hello", "circle"]);

  const done = markSent(both, "circle", epoch);
  expect(friendMessagesDue(done, epoch)).toEqual([]);
  expect(isMutual(receiveGrant(done, "qr", grantOf(NOW), NOW))).toBe(true);
});

test("who opens an invite sends the circle at once, and again only when it changed", () => {
  const invited = { ...friend, invite: { token: "ab".repeat(16), name: "Ana" } };
  expect(friendMessagesDue(invited, epoch)).toEqual(["hello", "circle"]);
  const sent = markSent(markSent(invited, "hello", epoch), "circle", epoch);
  expect(friendMessagesDue(sent, epoch)).toEqual([]);
  expect(friendMessagesDue(sent, startEpoch([epoch], RELAYS, NOW + 1))).toEqual(["circle"]);
  expect(friendMessagesDue({ ...invited, removed: true }, epoch)).toEqual([]);
});

test("a circle that overtakes the hello still makes a friendship", () => {
  const early = receiveGrant(markSent(friend, "hello", epoch), "qr", grantOf(NOW), NOW + 5);
  expect(isMutual(early)).toBe(true);
  expect(friendMessagesDue(early, epoch)).toEqual(["circle"]);
  const late = receiveHello(markSent(early, "circle", epoch), "qr", hello, NOW);
  expect(friendMessagesDue(late, epoch)).toEqual([]);
});

test("grants arrive in any order and repeat", () => {
  const grants = [grantOf(NOW), grantOf(NOW + 2), grantOf(NOW + 1)];
  const finals = [grants, grants.toReversed(), [...grants, ...grants]].map((list) =>
    list.reduce((state: Friend, grant) => receiveGrant(state, "qr", grant, NOW), friend),
  );
  for (const state of finals) expect(state.grant).toEqual(grants[1] ?? null);
});

test("a friend who lost everything gets the circle again, once", () => {
  const settled = markSent(receiveHello(markSent(friend, "hello", epoch), "qr", hello, NOW), "circle", epoch);
  expect(receiveHello(settled, "qr", hello, NOW)).toBe(settled);
  const again = receiveHello(settled, "qr", hello, NOW + 100);
  expect(friendMessagesDue(again, epoch)).toEqual(["circle"]);
  expect(friendMessagesDue(markSent(again, "circle", epoch), epoch)).toEqual([]);
  expect(friendMessagesDue(receiveHello(settled, "qr", { ...hello, holds: epoch.id }, NOW + 100), epoch)).toEqual([]);
});

test("mutual friends hear about how many friends I have, and only when a step is passed", () => {
  expect([0, 4, 5, 19, 20, 5000].map(friendStep)).toEqual([null, null, 5, 10, 20, 50]);
  const greeted = markSent(friend, "hello", epoch);
  const settled = markSent(receiveGrant(greeted, "qr", grantOf(NOW), NOW), "circle", epoch);
  expect(friendMessagesDue(greeted, epoch, 5)).toEqual([]);
  expect(friendMessagesDue(settled, epoch, 5)).toEqual(["hello"]);
  const told = markSent(settled, "hello", epoch, 5);
  expect(friendMessagesDue(told, epoch, 5)).toEqual([]);
  expect(friendMessagesDue(told, epoch, null)).toEqual(["hello"]);
  // Ben told me while I had a version that did not know about steps.
  const heard = receiveHello(settled, "qr", hello, NOW + 1);
  expect(receiveHello(heard, "qr", { ...hello, friendStep: 20 }, NOW + 1)).toEqual({ ...heard, friendStep: 20 });
});

test("two devices that change the epoch at once agree after a sync", () => {
  const start = startEpoch([], RELAYS, NOW);
  const has = (peer: number): Friend => ({
    ...newFriend({ peer: key(peer).pk, own: "qr", relays: RELAYS, identifier: null, verifiedAt: null }),
    helloSent: true,
    heardAt: NOW,
    sentEpochId: start.id,
  });
  const friends = [has(1), has(2), has(3)];
  const [dana, filip, gita] = friends.map(({ peer }) => peer);

  // The phone removes Dana while the laptop, offline, removes Filip. Each sends its own epoch to the others.
  const everyone = new Set(friends.map(({ peer }) => peer));
  const device = (removed: string | undefined) => {
    const list = friends.map((item) => ({ ...item, removed: item.peer === removed }));
    expect(needsNewEpoch(list, start, everyone, RELAYS)).toBe(true);
    const next = startEpoch([start], RELAYS, NOW + 10);
    return { next, list: list.map((item) => (item.removed ? item : markSent(item, "circle", next))) };
  };
  const [phone, laptop] = [device(dana), device(filip)];

  // Evolu keeps the last write of each column. Both devices end up with the same rows.
  const epochs = [start, phone.next, laptop.next];
  const merged = friends.map(({ peer }): Friend => {
    const a = required(phone.list.find((item) => item.peer === peer));
    const b = required(laptop.list.find((item) => item.peer === peer));
    const sentEpochId = a.removed ? b.sentEpochId : b.removed ? a.sentEpochId : b.sentEpochId;
    return { ...a, removed: a.removed || b.removed, sentEpochId };
  });
  const winner = required(currentEpoch(epochs));
  expect(currentEpoch(epochs.toReversed())).toEqual(winner);

  // Whichever epoch won, one removed person received it, so both devices see that another one is needed.
  const sentWinner = new Set(friends.map(({ peer }) => peer).filter((peer) => peer !== (winner === phone.next ? dana : filip)));
  expect(needsNewEpoch(merged, winner, sentWinner, RELAYS)).toBe(true);
  const finals = [startEpoch(epochs, RELAYS, NOW + 20), startEpoch(epochs, RELAYS, NOW + 21)];
  const final = required(currentEpoch([...epochs, ...finals]));
  expect(needsNewEpoch(merged, final, new Set([required(gita)]), RELAYS)).toBe(false);
  expect(merged.filter((item) => friendMessagesDue(item, final).includes("circle")).map(({ peer }) => peer)).toEqual([
    required(gita),
  ]);
});

test("somebody who may have the circle counts, also when no relay confirmed it", () => {
  const unconfirmed = [{ ...friend, removed: true }];
  expect(needsNewEpoch(unconfirmed, epoch, new Set([ben.pk]), RELAYS)).toBe(true);
  expect(needsNewEpoch(unconfirmed, epoch, new Set(), RELAYS)).toBe(false);
});

test("other relays need a new circle, sorting them or adding one does not", () => {
  const needs = (relays: string[]) => needsNewEpoch([friend], epoch, new Set([ben.pk]), relays);
  expect(needs(RELAYS.toReversed())).toBe(false);
  expect(needs(["wss://new.example", ...RELAYS.slice(1)])).toBe(false);
  expect(needs(["wss://new.example"])).toBe(true);
});

test("old circles are read until the posts in them have expired, unless a removed person has one", () => {
  const second = startEpoch([epoch], ["wss://new.example"], NOW + DAY);
  const third = startEpoch([epoch, second], RELAYS, NOW + 2 * DAY);
  const epochs = [second, epoch, third];
  const thiefHasFirst = (id: string) => new Set(id === epoch.id ? [thief.pk] : [ben.pk]);
  const removed: Friend = { ...friend, peer: thief.pk, removed: true };
  const read = (friends: Friend[], now: number) => epochsToRead(epochs, friends, thiefHasFirst, now);
  expect(read([friend], NOW + 3 * DAY)).toEqual([third, second, epoch]);
  expect(read([friend], NOW + 36 * DAY)).toEqual([third, second]);
  expect(read([friend, removed], NOW + 3 * DAY)).toEqual([third, second]);
  expect(read([friend], NOW + 900 * DAY)).toEqual([third]);
});

test("a new epoch is newer even when the clock is behind", () => {
  const future = { id: epoch.id, time: NOW + 1000 };
  expect(currentEpoch([startEpoch([future], RELAYS, NOW), future])?.time).toBe(NOW + 1001);
});

const context: FriendContext = {
  friends: [],
  contacts: new Map([[directory.hashOf(benNumber), benNumber]]),
  tokens: [],
};
const judge = (change: Partial<FriendContext>, message = hello, from = ben, proofs = [attested], inbox: OwnKey = "qr") =>
  judgeHello(from.pk, inbox, message, proofs, { ...context, ...change }, NOW).type;

test("who says hello", () => {
  const { token } = newFriendInvite(key(1).pk, "Ana", RELAYS, NOW);
  const scanned = { ...hello, token: token.token, name: "Ben", attestations: [] };
  expect(judge({})).toBe("contact");
  expect(judge({ contacts: new Map() })).toBe("stranger");
  expect(judge({ friends: [friend] })).toBe("friend");
  expect(judge({ tokens: [token] }, scanned, ben, [])).toBe("invited");
  expect(judge({ tokens: [{ ...token, usedBy: thief.pk }] }, scanned, ben, [])).toBe("stranger");
  expect(judge({ friends: [{ ...friend, removed: true }] })).toBe("ignore");
  // Somebody forwards an attestation that belongs to Ben.
  expect(judge({}, hello, thief)).toBe("stranger");
});

test("a scanned code still works after a day, but only with a question and for one person", () => {
  const { token } = newFriendInvite(me.pk, "Ana", RELAYS, NOW);
  const message = { ...hello, token: token.token, name: "Ben", attestations: [] };
  const read = (now: number, usedBy: string | null = null) =>
    judgeHello(ben.pk, "qr", message, [], { ...context, tokens: [{ ...token, usedBy }] }, now);
  expect(read(NOW + DAY - 1)).toEqual({ type: "invited", name: "Ben", isLate: false });
  expect(read(NOW + DAY)).toEqual({ type: "invited", name: "Ben", isLate: true });
  expect(read(NOW + 2 * DAY, ben.pk)).toMatchObject({ isLate: false });
  expect(read(NOW, thief.pk).type).toBe("stranger");
});

test("my other keys never react to somebody who knows one of them", () => {
  const tel = "tel:+420777333333";
  const known: Friend = { ...friend, own: "qr", heardAt: NOW, sentEpochId: epoch.id };
  expect(judge({ friends: [known] })).toBe("friend");
  expect(judge({ friends: [known] }, hello, ben, [attested], tel)).toBe("ignore");
  expect(receiveHello(known, tel, hello, NOW + 5)).toBe(known);
  expect(receiveGrant(known, tel, grantOf(NOW), NOW + 5)).toBe(known);
  const { token } = newFriendInvite(me.pk, "Ana", RELAYS, NOW);
  const scanned = { ...hello, token: token.token, attestations: [] };
  expect(judge({ tokens: [token] }, scanned, ben, [], tel)).toBe("stranger");
  // I wrote to Ben with my number, he has only my npub and writes there. Without an answer we would never meet.
  expect(judge({ friends: [{ ...friend, own: tel, helloSent: true }] }, hello, ben, [attested], "nostr:ab")).toBe("contact");
});

test("a new key for a friend's number needs a question", () => {
  const known: Friend = { ...friend, heardAt: NOW };
  const attack = directory.attest(thief.pk, benNumber, NOW + 50);
  const stale = directory.attest(thief.pk, benNumber, NOW - 50);
  const judgeKey = (attestation: typeof attack, change: Partial<FriendContext>) =>
    judgeContact(attestation, { ...context, ...change });
  expect(judgeKey(attack, { friends: [known] })).toEqual({ type: "new key", friend: known, verifiedAt: NOW + 50 });
  expect(judgeKey(stale, { friends: [known] }).type).toBe("ignore");
  expect(judgeKey(attack, { friends: [friend] }).type).toBe("contact");
  expect(judgeKey(attack, { contacts: new Map() }).type).toBe("stranger");
  // After a yes the old key stays removed, and the new one is the friend.
  const replaced = [{ ...known, removed: true }, { ...known, peer: thief.pk, verifiedAt: attack.verifiedAt }];
  expect(judgeKey(attack, { friends: replaced }).type).toBe("friend");
  expect(judgeKey(attested, { friends: replaced }).type).toBe("ignore");
});

test("a removed friend comes back with a new code, a blocked one does not", () => {
  const { token } = newFriendInvite(me.pk, "Ana", RELAYS, NOW);
  const scanned = { ...hello, token: token.token, name: "Ben" };
  const removed: Friend = { ...friend, heardAt: NOW, removed: true };
  const blocked: Friend = { ...removed, blocked: true };
  const newKey = directory.attest(thief.pk, benNumber, NOW + 50);

  // Neither the old key nor a new one for the same number is enough.
  for (const gone of [removed, blocked]) {
    expect(judge({ friends: [gone] })).toBe("ignore");
    expect(judgeContact(attested, { ...context, friends: [gone] }).type).toBe("ignore");
    expect(judgeContact(newKey, { ...context, friends: [gone] }).type).toBe("ignore");
    expect(judge({ friends: [gone], tokens: [{ ...token, usedBy: ben.pk }] }, scanned)).toBe("ignore");
  }
  expect(judge({ friends: [removed], tokens: [token] }, scanned)).toBe("invited");
  expect(judge({ friends: [blocked], tokens: [token] }, scanned)).toBe("ignore");
  // A blocked number stays blocked with another key.
  expect(judge({ friends: [blocked], tokens: [token] }, scanned, thief, [newKey])).toBe("ignore");
  expect(judge({ friends: [{ ...blocked, blocked: false }], tokens: [token] }, scanned)).toBe("invited");
});

test("messages go where the friend reads now", () => {
  const moved = receiveHello(friend, "qr", { ...hello, relays: ["wss://new.example"] }, NOW);
  expect(moved.relays).toEqual(["wss://new.example"]);
  const recommended = ["wss://common.example", "wss://other.example"];
  expect(inboxRelaysFor(moved.relays, recommended)).toEqual(["wss://new.example", "wss://common.example"]);
  expect(inboxRelaysFor(recommended, recommended)).toEqual(recommended);
  expect(inboxRelaysFor([], recommended)).toEqual(["wss://common.example"]);
});

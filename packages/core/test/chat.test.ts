import { expect, test } from "bun:test";
import {
  answerWithOtherFields,
  chatState,
  chatWrap,
  fitsChat,
  MAX_CIRCLE_PROOFS,
  DAY,
  newChatMessage,
  nobleSecp,
  openWrap,
  parseChatMessage,
  type ChatContent,
  type ChatMessage,
  type Reveal,
  type Trade,
} from "../src/index";
import { nextMessageTime } from "../src/chat";
import { chatTemplate, kindOf } from "../src/chat-message";
import { toRumor } from "../src/event";
import { key, NOW, photo, RELAYS, required } from "./fixtures";

const [owner, guest, stranger] = [key(1), key(2), key(3)];
const pair = { offer: owner.pk, request: guest.pk };
const nothing: Reveal["values"] = { name: null, photo: null, phone: null, npub: null };
const reveal = (name: string): Reveal => ({ values: { ...nothing, name }, proofs: [], attestation: null });
const bare = { mac: "ab".repeat(32), circles: [], friends: [] };
const trade: Trade = {
  sats: 100_000,
  price: { amount: "2500", currency: "CZK" },
  rate: { amount: "2500000", currency: "CZK" },
  place: "Kavárna",
  time: NOW + DAY,
  payments: ["lightning"],
};

function say(from: typeof owner, at: number, content: ChatContent): ChatMessage {
  const to = from === owner ? guest : owner;
  return required(parseChatMessage(toRumor(chatTemplate(content, to.pk, NOW + at), from.pk), pair));
}

const state = (messages: ChatMessage[], me = owner) => chatState(messages, pair, me.pk);

function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((item, i) => permutations(items.toSpliced(i, 1)).map((rest) => [item, ...rest]));
}

const request = say(guest, 0, {
  type: "request",
  text: "Je ještě volné?",
  relays: RELAYS,
  proof: { mac: "ab".repeat(32), circles: [{ pubkey: key(5).pk, mac: "cd".repeat(32) }], friends: [] },
});
const accept = say(owner, 1, { type: "accept", re: request.id });

test("a trade that an older version stored is read like one from a relay, and still sent as it was", () => {
  const content = { type: "trade", re: request.id, n: 1, trade: { ...trade, payments: ["cash", "bank"] as unknown as Trade["payments"] } } as const;
  const { id, created_at: at } = toRumor(chatTemplate(content, guest.pk, NOW + 2), owner.pk);
  const stored: ChatMessage = { ...content, id, from: owner.pk, at };
  expect(state([request, accept, stored]).trade?.trade.payments).toEqual(["cash", "other"]);
  expect(() => chatWrap(nobleSecp, stored, owner, pair, NOW)).not.toThrow();
});

test("a request that an older version stored is still sent as it was", () => {
  const old = { ...request, proof: { mac: "ab".repeat(32), circle: { pubkey: key(5).pk, mac: "cd".repeat(32) } } } as unknown as ChatMessage;
  expect(() => chatWrap(nobleSecp, old, guest, pair, NOW)).not.toThrow();
});

test("a request with everything in common has room for a long text", () => {
  const circles = Array.from({ length: MAX_CIRCLE_PROOFS }, () => ({ pubkey: "ab".repeat(32), mac: "cd".repeat(32) }));
  const proof = { mac: "ab".repeat(32), circles, friends: Array.from({ length: 128 }, () => "ab".repeat(8)) };
  const fits = (text: string) => fitsChat({ type: "request", text, relays: RELAYS, proof }, guest.pk, pair);
  expect(fits("Ž".repeat(5000))).toBe(true);
  expect(fits("好".repeat(5000))).toBe(false);
});

test("a deletion names the kind of what it deletes", () => {
  const file = say(owner, 1, { type: "file", file: photo });
  expect(chatTemplate({ type: "delete", ids: [file.id], kind: kindOf(file) }, guest.pk, NOW).tags).toEqual([
    ["p", guest.pk], ["e", file.id], ["k", "15"],
  ]);
});

test("every message type round trips", () => {
  const id = "cd".repeat(32);
  const contents: ChatContent[] = [
    { type: "text", text: "Ahoj 👋", re: null },
    { type: "text", text: "Ano", re: id },
    { type: "file", file: photo },
    { type: "reaction", re: id, emoji: "👍" },
    { type: "delete", ids: [id], kind: 14 },
    { type: "request", text: "", relays: RELAYS, proof: bare },
    { type: "request", text: "", relays: RELAYS, proof: { mac: id, circles: [{ pubkey: id, mac: id }, { pubkey: key(5).pk, mac: id }], friends: ["ab".repeat(8), "cd".repeat(8)] } },
    { type: "accept", re: id },
    { type: "decline", re: id, reason: "Už je pryč" },
    { type: "cancel", re: id },
    { type: "leave", re: id },
    { type: "trade", re: id, n: 1, trade },
    { type: "trade", re: id, n: 2, trade: { sats: null, price: null, rate: null, place: null, time: null, payments: [] } },
    { type: "trade-ok", re: id },
    { type: "reveal-ask", re: id, fields: ["name", "phone"] },
    {
      type: "reveal-ok",
      re: id,
      reveal: {
        values: { name: "Ana", photo, phone: "tel:+420777111111", npub: `nostr:${id}` },
        proofs: [{ pubkey: id, ciphertext: "xx" }],
        attestation: null,
      },
    },
    { type: "reveal-no", re: id },
  ];
  for (const content of contents) expect(say(guest, 0, content)).toMatchObject(content);
});

test("bad messages are rejected", () => {
  const parse = (content: ChatContent, from = guest, to = owner.pk) =>
    parseChatMessage(toRumor(chatTemplate(content, to, NOW), from.pk), pair);
  const text: ChatContent = { type: "text", text: "x", re: null };
  expect(parse(text)).not.toBeNull();
  expect(parse(text, stranger)).toBeNull();
  expect(parse(text, guest, guest.pk)).toBeNull();
  expect(parse({ ...text, text: "x".repeat(5001) })).toBeNull();
  expect(parse({ type: "accept", re: "short" })).toBeNull();
  expect(parse({ type: "request", text: "", relays: [], proof: bare })).toBeNull();
  expect(parse({ type: "trade", re: request.id, n: 1, trade: { ...trade, sats: 1.5 } })).toBeNull();
  expect(parse({ type: "trade", re: request.id, n: 0, trade })).toBeNull();
  expect(parse({ type: "request", text: "", relays: RELAYS, proof: { ...bare, mac: "" } })).toBeNull();
  expect(parse({ type: "reveal-ask", re: request.id, fields: [] })).toBeNull();
  expect(
    parse({ type: "reveal-ok", re: request.id, reveal: { values: nothing, proofs: [], attestation: null } }),
  ).toBeNull();
});

test("the full story reads the same in all 5040 orders", () => {
  const proposal = say(owner, 2, { type: "trade", re: request.id, n: 1, trade });
  const approval = say(guest, 3, { type: "trade-ok", re: proposal.id });
  const ask = say(guest, 4, { type: "reveal-ask", re: request.id, fields: ["name"] });
  const answer = say(owner, 5, { type: "reveal-ok", re: ask.id, reveal: reveal("Ana") });
  const reply = say(guest, 6, { type: "reveal-ok", re: ask.id, reveal: reveal("Ben") });
  const messages = [request, accept, proposal, approval, ask, answer, reply];
  const expected = state(messages);
  expect(expected).toMatchObject({
    phase: "accepted",
    trade: { id: proposal.id, by: "me", agreed: true, trade },
    reveal: { open: null, refused: false, due: null, waiting: null, sent: ["name"], received: [{ ask: ask.id, reveal: reveal("Ben") }] },
  });
  expect(permutations(messages).every((order) => Bun.deepEquals(state(order), expected))).toBe(true);
  expect(state([...messages, ...messages])).toEqual(expected);
  expect(state(messages, guest).reveal.received).toEqual([{ ask: ask.id, reveal: reveal("Ana") }]);
});

test("request phases", () => {
  const re = request.id;
  const cancel = say(guest, 1, { type: "cancel", re });
  const decline = say(owner, 2, { type: "decline", re, reason: "" });
  const leave = say(owner, 3, { type: "leave", re });
  const again = say(guest, 9, { type: "request", text: "A teď?", relays: RELAYS, proof: bare });
  const cases: [ChatMessage[], string][] = [
    [[], "none"],
    [[accept], "none"],
    [[request], "requested"],
    [[request, accept], "accepted"],
    [[request, accept, decline], "declined"],
    [[request, cancel, accept], "cancelled"],
    [[request, accept, leave], "left"],
    [[request, accept, leave, again], "requested"],
    [[request, accept, leave, again, say(owner, 10, { type: "accept", re: again.id })], "accepted"],
    // Each side can only do its own part.
    [[request, say(guest, 1, { type: "accept", re })], "requested"],
    [[request, say(owner, 1, { type: "cancel", re })], "requested"],
    [[say(owner, 0, { type: "request", text: "", relays: RELAYS, proof: bare })], "none"],
  ];
  for (const [messages, phase] of cases) {
    for (const order of permutations(messages)) expect(state(order).phase).toBe(phase as never);
  }
  expect(state([request, accept, decline]).decided).toEqual(decline as never);
  expect(state([request, accept, leave]).decided).toEqual(leave as never);
  expect(state([request]).decided).toBeNull();
});

test("an approval belongs to one proposal", () => {
  const first = say(owner, 2, { type: "trade", re: request.id, n: 1, trade });
  const second = say(owner, 4, { type: "trade", re: request.id, n: 2, trade: { ...trade, sats: 90_000 } });
  const okFirst = say(guest, 5, { type: "trade-ok", re: first.id });
  const okSecond = say(guest, 6, { type: "trade-ok", re: second.id });
  const selfApproval = say(owner, 6, { type: "trade-ok", re: second.id });
  const base = [request, accept];
  expect(state([...base, first, okFirst]).trade).toMatchObject({ id: first.id, agreed: true });
  // The approval of the first proposal crossed the second one on the way.
  expect(state([...base, first, second, okFirst]).trade).toMatchObject({ id: second.id, agreed: false });
  expect(state([...base, first, second, okFirst, selfApproval]).trade?.agreed).toBe(false);
  expect(state([...base, first, second, okFirst, okSecond]).trade?.agreed).toBe(true);
  expect(state([...base, first, second, okFirst]).earlierTrades).toMatchObject([{ id: first.id, agreed: true }]);
  expect(state([...base, okSecond]).trade).toBeNull();
  expect(state([request, first, okFirst]).trade).toBeNull();
  expect(state([...base, first], guest).trade?.by).toBe("them");
  expect([state(base).nextTrade, state([...base, first, second]).nextTrade]).toEqual([1, 3]);
});

test("the highest number is the current proposal, whatever the clocks say", () => {
  const late = say(guest, 500, { type: "trade", re: request.id, n: 1, trade });
  const early = say(owner, 2, { type: "trade", re: request.id, n: 2, trade });
  const rival = say(guest, 3, { type: "trade", re: request.id, n: 2, trade: { ...trade, sats: 5 } });
  expect(state([request, accept, late, early]).trade?.id).toBe(early.id);
  const lowest = early.id < rival.id ? early.id : rival.id;
  for (const order of permutations([late, early, rival])) {
    expect(state([request, accept, ...order]).trade?.id).toBe(lowest);
  }
  // The one that lost is no line of the chat, where it could stand last.
  expect(state([request, accept, early, rival]).timeline.filter(({ type }) => type === "proposed").map(({ message }) => message.id)).toEqual([lowest]);
});

test("values are due only after a yes to my own question", () => {
  const base = [request, accept];
  const ask = say(owner, 2, { type: "reveal-ask", re: request.id, fields: ["name", "photo"] });
  const ok = say(guest, 3, { type: "reveal-ok", re: ask.id, reveal: reveal("Ben") });
  const mine = say(owner, 4, { type: "reveal-ok", re: ask.id, reveal: reveal("Ana") });

  expect(state([...base, ask]).reveal).toMatchObject({ open: { id: ask.id, by: "me" }, due: null, sent: [] });
  expect(state([...base, ask], guest).reveal).toMatchObject({
    open: { by: "them", fields: ["name", "photo"] },
    due: null,
  });
  expect(state([...base, ask, ok]).reveal).toMatchObject({
    open: null,
    // Ben gave no photo, so he gets none.
    due: { id: ask.id, fields: ["name"] },
    received: [{ ask: ask.id, reveal: reveal("Ben") }],
  });
  expect(state([...base, ask, ok], guest).reveal).toMatchObject({
    due: null,
    waiting: { id: ask.id, fields: ["name", "photo"] },
    sent: ["name"],
    received: [],
  });
  expect(state([...base, ask, ok, mine]).reveal).toMatchObject({ due: null, sent: ["name"] });
  expect(state([...base, ask, ok, mine], guest).reveal).toMatchObject({ waiting: null });

  // A question is used once, so a second answer changes nothing.
  const twice = say(guest, 5, { type: "reveal-ok", re: ask.id, reveal: reveal("Someone else") });
  expect(state([...base, ask, ok, twice]).reveal.received).toEqual([{ ask: ask.id, reveal: reveal("Ben") }]);

  // Nothing goes out for an unknown question, an unaccepted request, or after somebody left.
  expect(state([...base, ok]).reveal).toMatchObject({ due: null, received: [] });
  expect(state([request, ask, ok]).reveal.due).toBeNull();
  expect(state([...base, ask, ok, say(guest, 5, { type: "leave", re: request.id })]).reveal).toMatchObject({
    due: null,
    received: [{ ask: ask.id, reveal: reveal("Ben") }],
  });
  // The one who asked cannot answer for the other side.
  expect(state([...base, ask, mine], guest).reveal).toMatchObject({ received: [], sent: [] });
});

test("refusing, asking again, and asking at the same time", () => {
  const base = [request, accept];
  const ask = say(owner, 2, { type: "reveal-ask", re: request.id, fields: ["name"] });
  const no = say(guest, 3, { type: "reveal-no", re: ask.id });
  const second = say(owner, 4, { type: "reveal-ask", re: request.id, fields: ["name"] });
  const ok = say(guest, 5, { type: "reveal-ok", re: ask.id, reveal: reveal("Ben") });
  expect(state([...base, ask, no]).reveal).toMatchObject({ open: null, refused: true, due: null });
  expect(state([...base, ask, no, second]).reveal).toMatchObject({ open: { id: second.id }, refused: false });
  // Whoever said no cannot take a yes from it later, or with an earlier time.
  const early = say(guest, 2, { type: "reveal-ok", re: ask.id, reveal: reveal("Ben") });
  for (const yes of [ok, early]) {
    expect(state([...base, ask, no, yes]).reveal).toMatchObject({ refused: true, open: null, due: null, received: [] });
    expect(state([...base, ask, no, yes, second]).reveal).toMatchObject({ open: { id: second.id }, due: null });
  }
  // A yes to an older question gets nothing.
  expect(state([...base, ask, second, ok]).reveal).toMatchObject({ open: { id: second.id }, due: null });
  // After a complete exchange, a no changes nothing.
  const mine = say(owner, 6, { type: "reveal-ok", re: ask.id, reveal: reveal("Ana") });
  expect(state([...base, ask, ok, mine, no]).reveal).toMatchObject({ received: [{ ask: ask.id }], sent: ["name"] });

  const crossing = say(guest, 2, { type: "reveal-ask", re: request.id, fields: ["phone"] });
  const views = [owner, guest].map((me) => state([...base, ask, crossing], me).reveal.open);
  expect(views[0]?.id).toBe(required(views[1]).id);
  expect(new Set(views.map((open) => open?.by))).toEqual(new Set(["me", "them"]));
});

test("answering with fewer fields refuses the question and asks another one", () => {
  const base = [request, accept];
  const ask = say(owner, 2, { type: "reveal-ask", re: request.id, fields: ["name", "photo", "phone"] });
  const [no, less] = answerWithOtherFields(ask, request.id, ["name"]).map((content, i) => say(guest, 3 + i, content));
  const chat = [...base, ask, required(no), required(less)];
  for (const order of permutations(chat)) {
    const { open, due, sent } = state(order).reveal;
    expect({ open, due, sent }).toEqual({ open: { id: required(less).id, by: "them", fields: ["name"] }, due: null, sent: [] });
  }
  // Nothing goes out before the owner agrees to the shorter list, and then only that.
  expect(state(chat, guest).reveal).toMatchObject({ open: { by: "me" }, due: null });
  const yes = say(owner, 5, { type: "reveal-ok", re: required(less).id, reveal: reveal("Ana") });
  expect(state([...chat, yes], guest).reveal).toMatchObject({ open: null, due: { id: required(less).id, fields: ["name"] } });
  expect(state([...chat, yes]).reveal).toMatchObject({ waiting: { fields: ["name"] }, sent: ["name"] });
});

test("an answer with nothing I asked for gets nothing", () => {
  const ask = say(owner, 2, { type: "reveal-ask", re: request.id, fields: ["phone"] });
  const ok = say(guest, 3, { type: "reveal-ok", re: ask.id, reveal: reveal("Ben") });
  expect(state([request, accept, ask, ok]).reveal).toMatchObject({ open: null, due: null, received: [{ ask: ask.id }] });
});

test("timeline with reactions and deletions", () => {
  const text = say(guest, 2, { type: "text", text: "Omyl", re: null });
  const file = say(owner, 3, { type: "file", file: photo });
  const messages = [
    request,
    text,
    file,
    say(owner, 4, { type: "reaction", re: text.id, emoji: "👍" }),
    say(owner, 5, { type: "reaction", re: text.id, emoji: "😂" }),
    say(owner, 6, { type: "delete", ids: [text.id], kind: 14 }),
  ];
  const { timeline } = state(messages);
  expect(timeline.map(({ message }) => message.id)).toEqual([request.id, text.id, file.id]);
  expect(timeline[1]).toMatchObject({ type: "message", reactions: [{ from: owner.pk, emoji: "😂" }] });
  const deleted = state([...messages, say(guest, 7, { type: "delete", ids: [text.id], kind: 14 })]);
  expect(deleted.timeline.map(({ type }) => type)).toEqual(["message", "deleted", "message"]);
});

test("the timeline has one line for each thing that was decided", () => {
  const ask = say(owner, 5, { type: "reveal-ask", re: request.id, fields: ["name"] });
  const proposal = say(guest, 3, { type: "trade", re: request.id, n: 1, trade });
  const messages = [
    request,
    // Only the author accepts, and only the other side approves.
    say(guest, 1, { type: "accept", re: request.id }),
    accept,
    proposal,
    say(guest, 4, { type: "trade-ok", re: proposal.id }),
    say(owner, 4, { type: "trade-ok", re: proposal.id }),
    say(owner, 6, { type: "trade-ok", re: proposal.id }),
    ask,
    say(guest, 7, { type: "reveal-ok", re: ask.id, reveal: reveal("Ben") }),
    say(owner, 8, { type: "reveal-ok", re: ask.id, reveal: reveal("Ana") }),
  ];
  const linesFor = (me: string) => chatState(messages, pair, me).timeline.map(({ type, message }) => `${type} ${message.at - NOW}`);
  expect(linesFor(owner.pk)).toEqual(["message 0", "accepted 1", "proposed 3", "agreed 4", "revealed 7"]);
  expect(linesFor(guest.pk)).toEqual(["message 0", "accepted 1", "proposed 3", "agreed 4", "revealed 8"]);
});

test("message times follow what was seen, not a slow or a hostile clock", () => {
  expect(nextMessageTime([request, accept], NOW - 500)).toBe(NOW + 2);
  expect(nextMessageTime([request], NOW + 500)).toBe(NOW + 500);
  expect(nextMessageTime([{ ...request, at: NOW * 1000 }], NOW)).toBe(NOW + DAY);
});

test("a huge trade number does not end the talk about terms", () => {
  const offers = (n: number, by = guest, at = n) => say(by, at, { type: "trade", re: request.id, n, trade });
  const huge = offers(Number.MAX_SAFE_INTEGER, guest, 5);
  const chat = [request, accept, offers(1, owner, 2), huge];
  expect(state(chat)).toMatchObject({ trade: { by: "me" }, nextTrade: 2 });
  const { nextTrade } = state(chat);
  expect(state([...chat, offers(nextTrade, guest, 6)])).toMatchObject({ trade: { by: "them" }, nextTrade: 3 });
  // Proposals for an earlier request have no say.
  const again = say(guest, 9, { type: "request", text: "", relays: RELAYS, proof: bare });
  expect(state([...chat, again, say(owner, 10, { type: "accept", re: again.id })])).toMatchObject({ trade: null, nextTrade: 1 });
});

test("a message that is sent twice is one message", () => {
  const known = [request, accept];
  const message = newChatMessage({ type: "text", text: "Přijdu", re: null }, { me: guest.pk, pair, known, now: NOW });
  expect(message.at).toBe(NOW + 2);
  const received = [NOW, NOW + 5 * DAY].map((now) => {
    const wrap = chatWrap(nobleSecp, message, guest, pair, now);
    expect(now - wrap.created_at).toBeLessThanOrEqual(DAY);
    return required(parseChatMessage(required(openWrap(nobleSecp, wrap, owner, now).rumor), pair));
  });
  expect(received).toEqual([message, message]);
  expect(() => newChatMessage({ type: "accept", re: "short" }, { me: owner.pk, pair, known, now: NOW })).toThrow("chat message");
});

test("thousands of deletions and reactions do not freeze the phone", () => {
  const texts = Array.from({ length: 4000 }, (_, i) => say(guest, i, { type: "text", text: String(i), re: null }));
  const deletes = texts.map(({ id }, i) => say(guest, i, { type: "delete", ids: [id], kind: 14 }));
  const reactions = texts.map(({ id }, i) => say(owner, i, { type: "reaction", re: id, emoji: "x" }));
  const started = performance.now();
  expect(state([request, ...texts, ...deletes, ...reactions]).timeline.filter(({ type }) => type === "message").length).toBe(1);
  expect(performance.now() - started).toBeLessThan(500);
});

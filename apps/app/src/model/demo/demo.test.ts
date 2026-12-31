import assert from "node:assert/strict";
import { test } from "node:test";
import { recoveryKeyToRoot } from "@vextr/core";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { noFilters } from "../filters";
import type { Page } from "../market";
import type { Model } from "../model";
import type { Id } from "../shared";
import { NO_TERMS } from "../trade";
import { createDemo, loadScenario, scenarios, type Scenario } from ".";
import { getState, isIdle } from "./store";

const demo = createDemo("market");

/** What a hook gives to a component right now. */
function read<T>(hook: () => T): T {
  const results: T[] = [];
  function Reader() {
    results.push(hook());
    return null;
  }
  renderToString(createElement(Reader));
  return results[0] as T;
}

/** Until everything that takes time has happened. */
async function settle() {
  do await new Promise((resolve) => setTimeout(resolve));
  while (!isIdle());
}

function load(scenario: Scenario): Model {
  loadScenario(scenario, 0);
  return demo;
}

function ready<Name extends string, T>(page: Page<Name, T>): { readonly [name in Name]: T } {
  if (page.state !== "ready") assert.fail(page.state);
  return page;
}

const chatOf = (id: Id) => ready(read(() => demo.chats.useChat(id))).chat;

test("every hook answers in every scenario", () => {
  for (const scenario of scenarios) {
    load(scenario);
    const filters = noFilters("EUR");
    const { chats, offers, myOffers, people, clubs } = getState();
    read(() => {
      const { app, session, phone, nostr, invites, market, prices, photos, places, account, network, reveal } = demo;
      return [
        app.useStatus(), app.useBadges(), app.useCamera(), app.useOpenedNotice(), session.useSession(),
        phone.useVerification(), phone.useContacts("a"), phone.useLookup(), nostr.useLogin(), nostr.useFollows(""), nostr.usePrivateLists(),
        invites.useMyCode(), market.useMarket(), market.useFilters(), market.useMatches(filters), market.useCrowd("taxi"),
        market.useOffer(offers[0]?.id ?? "x"), market.useHiddenCircles(), market.useHiddenOffers(), market.useSetup(),
        demo.offers.useMyOffers(), demo.offers.useMyOffer(myOffers[0]?.id ?? "x"), demo.offers.useAudience(),
        demo.drafts.useDraft("new"), demo.drafts.useDraft(myOffers[0]?.id ?? "x"),
        demo.chats.useChats(""), demo.chats.useChat(chats[0]?.id ?? "x"), demo.chats.useMessages(chats[0]?.id ?? "x"),
        reveal.useMyDetails(), demo.people.usePeople(), demo.people.useFriends(""), demo.people.useConnecting(""),
        demo.people.useFriend(people[1]?.id ?? "x"), demo.clubs.useClubs(), demo.clubs.useClub(clubs[0]?.id ?? "x"),
        account.useMe(), account.useBackedUp(), account.useNotifications(), account.useWaking(), account.usePreferences(), account.useAbout(),
        network.useNetwork(), prices.useRate("CZK"), photos.usePhoto(null), places.usePlaces("brno"),
      ];
    });
  }
});

test("the same state gives the same objects", () => {
  load("market");
  const hook = () => demo.market.useMarket();
  assert.equal(read(hook), read(hook));
  const [before] = read(hook).rows;
  demo.chats.markRead("open");
  assert.equal(read(hook).rows[0], before);
});

test("the market has a reason to be empty in every case", () => {
  const empty = (scenario: Scenario) => read(load(scenario).market.useMarket).empty;
  assert.equal(empty("new"), "no people");
  assert.equal(empty("quiet"), "no offers");
  assert.equal(empty("loading"), "loading");
  assert.equal(empty("offline-empty"), "offline");
  assert.equal(empty("market"), null);
  demo.market.setFilters({ ...noFilters("CZK"), search: "nothing like this" });
  assert.equal(read(demo.market.useMarket).empty, "all filtered");
});

test("every footer, next step and note is in the market scenario", () => {
  load("market");
  const { offers, myOffers, chats } = getState();
  const footers = [...offers, ...myOffers].map(({ id }) => ready(read(() => demo.market.useOffer(id))).offer.footer.state);
  assert.deepEqual(new Set(footers), new Set(["can request", "talking", "cooling down", "ended", "paused", "mine"]));
  const steps = chats.map(({ id }) => chatOf(id).next);
  assert.deepEqual(
    new Set(steps),
    new Set([null, "answer reveal", "answer trade", "answer changed trade", "wait for trade", "propose trade", "meet", "done"]),
  );
  const list = read(() => demo.chats.useChats(""));
  assert.equal(list.requests.length, 3);
  assert.deepEqual(
    new Set([...list.requests, ...list.chats].map(({ note }) => note)),
    new Set([
      "new request", "waiting for answer", "accepted", "declined", "cancelled", "left", "blocked", "offer ended",
      "answer trade", "trade sent", "agreed", "done", "answer reveal", "revealed",
    ]),
  );
});

test("a report hides an offer with its chat until it is shown again", () => {
  load("market");
  const { chats, market } = demo;
  const { offer } = chatOf("open");
  const footer = () => ready(read(() => market.useOffer(offer.id))).offer.footer.state;
  const hidden = () => read(market.useHiddenOffers).map(({ offer: { id }, by }) => [id, by]);
  chats.report("open", "scam");
  assert.deepEqual([chatOf("open").phase.type, footer(), hidden()], ["blocked", "hidden", [[offer.id, "my report"]]]);
  market.hide(offer.id, false);
  assert.deepEqual([chatOf("open").phase.type, footer(), hidden()], ["left", "can request", []]);
});

test("a chat is found by everybody we have in common", () => {
  load("market");
  const found = read(() => demo.chats.useChats("Lucie")).chats.map(({ id }) => id);
  assert.deepEqual(found, ["request-waiting", "left"]);
});

test("a new person becomes connected and sees offers", async () => {
  load("new");
  const { phone } = demo;
  const number = await phone.checkNumber("CZ", "777 000 200");
  assert.ok(number.ok);
  phone.sendCode(number.value);
  await settle();
  phone.confirmCode("111111");
  await settle();
  const verification = read(phone.useVerification);
  assert.ok(verification.step === "code" && verification.problem === "wrong code");
  phone.confirmCode("123456");
  phone.readContacts();
  await settle();
  assert.equal(read(phone.useVerification).step, "verified");
  phone.startLookup();
  await settle();
  const lookup = read(phone.useLookup);
  assert.ok(lookup.state === "finished" && lookup.onVextr.length > 5);
  assert.ok(read(demo.market.useMarket).count > 10);
});

test("an offer goes from a draft to published", async () => {
  load("market");
  const { drafts, offers } = demo;
  assert.equal(drafts.publish("new").ok, false);
  drafts.change("new", { type: "item", side: "sell", title: "Kytara", inPerson: false, remote: true, payments: ["cash"] });
  drafts.change("new", { audience: { to: "friends", clubs: [] } });
  await drafts.addPhotos("new", [{ uri: "file:///guitar.jpg", width: 100, height: 80 }]);
  const page = read(() => drafts.useDraft("new"));
  drafts.change("new", { price: { ...(page?.draft.price ?? assert.fail()), amount: "2 500" } });
  await settle();
  const published = drafts.publish("new");
  assert.ok(published.ok);
  await settle();
  const { offer } = ready(read(() => offers.useMyOffer(published.value)));
  assert.equal(offer.publishing.state, "sent");
  assert.equal(offer.photos.length, 1);
  assert.equal(read(() => drafts.useDraft("new"))?.draft.title, "");
});

test("editing keeps the offer and its photos", () => {
  load("market");
  const { drafts } = demo;
  const before = read(() => drafts.useDraft("my-chairs"));
  assert.deepEqual(before?.problems, []);
  drafts.change("my-chairs", { title: "Lyže" });
  assert.deepEqual(drafts.publish("my-chairs"), { ok: true, value: "my-chairs" });
  const { offer } = ready(read(() => demo.offers.useMyOffer("my-chairs")));
  assert.equal(offer.title, "Lyže");
  assert.equal(offer.photos.length, 1);
});

test("a request is accepted, a trade agreed and a person revealed", async () => {
  load("market");
  const { market, chats, reveal } = demo;
  const asked = market.request("tent", "Ahoj");
  assert.deepEqual(asked, { ok: false, reason: "offer ended" });
  market.showNew();
  const request = market.request("tent", "Ahoj");
  assert.ok(request.ok);
  await settle();
  assert.equal(chatOf(request.value).phase.type, "open");

  assert.equal(chats.propose(request.value, NO_TERMS).ok, false);
  assert.ok(chats.propose(request.value, { ...NO_TERMS, place: "Brno" }).ok);
  assert.equal(chatOf(request.value).next, "wait for trade");
  await settle();
  assert.equal(chatOf(request.value).next, "meet");

  assert.ok(reveal.ask(request.value, ["name"]).ok);
  await settle();
  const { person, reveal: shown } = chatOf(request.value);
  assert.equal(person.known?.name, "Ondřej");
  assert.equal(shown.friendship, "needs phone or npub");
});

test("somebody I added is a friend only after their app answers", async () => {
  load("market");
  const { invites, people } = demo;
  const add = async (code: string) => {
    const added = await invites.addFriend(`vextr:friend/${code}`, { nickname: "Ondra", myName: "Terka" });
    assert.ok(added.ok);
    await settle();
    return ready(read(() => people.useFriend(added.value.id))).friend.isWaiting;
  };
  assert.equal(await add("demo"), false);
  assert.equal(await add("used"), true);
});

test("nobody agrees to terms that are not on screen", () => {
  load("market");
  assert.deepEqual(demo.chats.agree("trade-proposed", "older"), { ok: false, reason: "terms changed" });
  const { trade } = chatOf("trade-proposed");
  assert.ok(trade.state !== "none" && demo.chats.agree("trade-proposed", trade.id).ok);
  assert.equal(chatOf("trade-proposed").trade.state, "agreed");
});

test("messages wait while offline and go out later", async () => {
  load("offline");
  demo.chats.sendText("open", "Ahoj", null);
  const last = () => read(() => demo.chats.useMessages("open")).at(-1);
  assert.equal(last()?.delivery, "waiting");
  demo.app.retryConnection();
  await settle();
  assert.equal(last()?.delivery, "sent");
  assert.equal(read(demo.app.useStatus).offline, false);
});

test("contacts are chosen and left out only among those that the search found", () => {
  load("lookup");
  const { phone } = demo;
  const listFor = (search: string) => {
    const contacts = read(() => phone.useContacts(search));
    return contacts.state === "ready" ? contacts : assert.fail(contacts.state);
  };
  const before = listFor("").selected;
  const found = listFor("adam").rows.filter(({ leftOut }) => !leftOut);
  assert.ok(found.length > 0 && found.length < before);
  phone.leaveOut(found.map(({ id }) => id), true);
  assert.equal(listFor("").selected, before - found.length);
  phone.leaveOut(found.map(({ id }) => id), false);
  assert.equal(listFor("").selected, before);
  assert.equal(listFor("zzzzz").rows.length, 0);
});

test("the numbers on different screens agree", () => {
  load("market");
  const { friends, connecting } = read(demo.people.usePeople);
  const lookup = read(demo.phone.useLookup);
  assert.ok(lookup.state === "finished");
  assert.equal(friends, 38);
  assert.equal(friends, read(demo.offers.useAudience).friends);
  assert.ok(lookup.connecting >= connecting + lookup.onVextr.length);
  load("lookup");
  const contacts = read(() => demo.phone.useContacts(""));
  assert.equal(contacts.state === "ready" && contacts.selected, 248);
});

test("the recovery key is saved and brings the account back from messy text", async () => {
  const { account, market } = load("market");
  const card = () => read(market.useSetup)?.type;
  assert.equal(card(), "recovery key");
  account.markBackedUp();
  assert.equal(read(account.useBackedUp), true);
  assert.notEqual(card(), "recovery key");

  const key = read(account.useRecoveryKey) ?? assert.fail();
  assert.equal(recoveryKeyToRoot(key), null);
  const { session } = load("welcome");
  assert.deepEqual(await session.restore(key.slice(1)), { ok: false, reason: "invalid" });
  assert.equal((await session.restore(` ${key.toUpperCase()}\r\n`)).ok, true);
});

import { afterAll, beforeAll, expect, test } from "bun:test";
import { rowId } from "@/engine/storage/tables";
import { ask, chatOf, meet, offersFor, openChat, publish, titles } from "./support/offers";
import { bringPhone, createPerson, eventually, lookAround, reopen, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

async function newPeople(): Promise<[Person, Person]> {
  const people: [Person, Person] = [createPerson(servers.config), createPerson(servers.config)];
  await Promise.all(people.map(lookAround));
  await meet(...people);
  return people;
}

const see = (person: Person, title: string) => eventually(() => offersFor(person).find((offer) => offer.title === title), title);
const hiddenIn = ({ market }: Person) => market.useHiddenOffers().map(({ offer, reported }) => [offer.title, reported]);
const phaseIn = (person: Person, chat: string) => chatOf(person, chat)?.phase.type;
const footerIn = ({ market }: Person, id: string) => {
  const page = market.useOffer(id);
  return page.state === "ready" ? page.offer.footer.state : page.state;
};

test("a hidden offer takes no request until it is shown again", async () => {
  const [host, guest] = await newPeople();
  publish(host, "Kolo", { to: "friends" });
  const { id } = await see(guest, "Kolo");
  guest.market.hide(id, true);
  expect(titles(guest)).toEqual([]);
  expect(hiddenIn(guest)).toEqual([["Kolo", false]]);
  expect(footerIn(guest, id)).toBe("hidden");
  expect(guest.market.request(id, "Ahoj")).toEqual({ ok: false, reason: "hidden" });
  guest.market.hide(id, false);
  expect(titles(guest)).toEqual(["Kolo"]);
  expect(hiddenIn(guest)).toEqual([]);
  expect(guest.market.request(id, "Ahoj").ok).toBe(true);
});

test("a report hides the offer and blocks its chat on all my devices, and can be taken back", async () => {
  const [host, guest] = await newPeople();
  const chat = await openChat(host, guest);
  const { id } = await see(guest, "Kolo");
  guest.market.report(id);
  expect(hiddenIn(guest)).toEqual([["Kolo", true]]);
  expect(phaseIn(guest, chat)).toBe("blocked");
  await eventually(() => phaseIn(host, chat) === "left", "an ended chat, and not a blocked one");

  const second = await reopen(guest, servers.config);
  await eventually(() => hiddenIn(second)[0]?.[1], "the report on another device");
  expect(phaseIn(second, chat)).toBe("blocked");

  guest.market.hide(id, false);
  expect(titles(guest)).toEqual(["Kolo"]);
  expect(phaseIn(guest, chat)).toBe("left");
  expect(footerIn(guest, id)).toBe("can request");
});

test("blocking a chat hides its offer, also while my request waits and after they left", async () => {
  const [host, guest] = await newPeople();
  const waiting = await ask(host, guest, "Kolo");
  guest.chats.block(waiting);
  await eventually(() => phaseIn(host, waiting) === "cancelled", "the end of the request");
  const left = await openChat(host, guest, "Lampa");
  host.chats.leave(left);
  await eventually(() => phaseIn(guest, left) === "left", "the end of the chat");
  guest.chats.block(left);
  expect(titles(guest)).toEqual([]);
  expect(hiddenIn(guest).toSorted()).toEqual([["Kolo", false], ["Lampa", false]]);
  // Nobody proved who they are here, so the friend stays.
  expect(guest.people.usePeople().friends).toBe(1);
  guest.chats.unblock(left);
  expect(titles(guest)).toEqual(["Lampa"]);
  expect(phaseIn(guest, left)).toBe("left");
});

test("a report about somebody who asked me blocks only that chat", async () => {
  const [host, guest] = await newPeople();
  const chat = await ask(host, guest);
  host.chats.report(chat);
  expect(phaseIn(host, chat)).toBe("blocked");
  expect(hiddenIn(host)).toEqual([]);
  expect(host.offers.useMyOffers().active).toHaveLength(1);
  await eventually(() => phaseIn(guest, chat) === "declined", "a refusal");
  await ask(host, guest, "Lampa");
  host.chats.unblock(chat);
  expect(phaseIn(host, chat)).toBe("declined");
});

let number = 601900001;

/** Friends by phone, and in a chat the guest proved the number. */
async function revealed() {
  const [host, guest] = [createPerson(servers.config), createPerson(servers.config)];
  const numbers = [String(number++), String(number++)] as const;
  await Promise.all([host, guest].map(lookAround));
  await bringPhone(host, numbers[0], `${numbers[1]}, Guest`);
  await bringPhone(guest, numbers[1], `${numbers[0]}, Host`);
  await eventually(() => host.people.usePeople().friends + guest.people.usePeople().friends === 2, "friends by phone");
  const chat = await openChat(guest, host);
  guest.reveal.ask(chat, ["phone"]);
  const question = await eventually(() => {
    const found = chatOf(host, chat)?.reveal.question;
    return found?.state === "they asked" && found;
  }, "a question");
  await host.reveal.accept(chat, question.id);
  await eventually(() => chatOf(host, chat)?.reveal.theirs?.phone?.verified, "a proven number");
  return { host, chat };
}

test("blocking in a chat blocks the friend who proved the number there, a report does not", async () => {
  const { host, chat } = await revealed();
  host.chats.report(chat);
  expect(host.people.usePeople().friends).toBe(1);
  host.chats.block(chat);
  expect(host.people.useBlocked()).toMatchObject([{ name: "Guest" }]);
  expect(host.people.usePeople().friends).toBe(0);
});

test("blocking a friend blocks the chat in which they proved the number", async () => {
  const { host, chat } = await revealed();
  host.people.block(host.people.useFriends("")[0]?.id ?? "");
  expect(phaseIn(host, chat)).toBe("blocked");
  expect(titles(host)).toEqual([]);
});

test("an account from before the rules keeps everything and is asked once", async () => {
  const local = new Map();
  const ana = createPerson(servers.config, { local });
  await lookAround(ana);
  ana.account.setName("Ana");
  await ana.app.saved();
  ana.cloud.shared.get("setting")?.delete(rowId("rules"));

  const start = async () => {
    const again = createPerson(servers.config, { cloud: ana.cloud, secrets: ana.secrets, local });
    await eventually(() => again.session.useSession().state !== "opening", "the start");
    return again;
  };
  const updated = await start();
  expect(updated.session.useSession()).toEqual({ state: "rules" });
  updated.session.agreeToRules();
  expect(updated.session.useSession()).toEqual({ state: "ready" });
  expect(updated.account.useMe().name).toBe("Ana");
  await updated.app.saved();
  expect((await start()).session.useSession()).toEqual({ state: "ready" });
});

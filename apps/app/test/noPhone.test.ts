import { afterAll, beforeAll, expect, test } from "bun:test";
import { readInvite } from "./support/invites";
import { createPerson, eventually, lookAround, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

const NOBODY = "http://127.0.0.1:9";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

/** Without a phone number, and with nobody there who could confirm one. */
async function newPerson(name: string) {
  const { config } = servers;
  const person = createPerson({
    ...config,
    verifier: { ...config.verifier, baseUrl: NOBODY },
    directories: config.directories.map((directory) => ({ ...directory, baseUrl: NOBODY })),
  });
  await lookAround(person);
  expect(person.account.setName(name).ok).toBe(true);
  person.invites.setMyName(name);
  return person;
}

async function meet(host: Person, guest: Person, names: { readonly host: string; readonly guest: string }) {
  const friends = () => host.people.usePeople().friends + guest.people.usePeople().friends;
  const before = friends();
  expect((await guest.invites.addFriend(readInvite(host), { nickname: names.host, myName: names.guest })).ok).toBe(true);
  await eventually(() => friends() === before + 2, "a friendship by QR code");
}

const chatOf = (person: Person, id: string) => {
  const page = person.chats.useChat(id);
  return page.state === "ready" ? page.chat : null;
};

test("everything but finding saved contacts works without a phone number", async () => {
  const [ana, eva, cyril] = await Promise.all([newPerson("Ana"), newPerson("Eva"), newPerson("Cyril")]);
  await meet(eva, ana, { host: "Eva", guest: "Ana" });
  await meet(eva, cyril, { host: "Eva", guest: "Cyril" });

  ana.drafts.change("new", {
    type: "bitcoin",
    side: "sell",
    price: { mode: "range", amount: "", min: "1000", max: "5000", currency: "CZK", per: null, premium: 1 },
    remote: true,
    payments: ["bank"],
    audience: { to: "friends of friends", clubs: [] },
  });
  const published = ana.drafts.publish("new");
  if (!published.ok) throw new Error(JSON.stringify(published.problems));
  const seen = await eventually(() => cyril.market.useMarket().rows[0], "the offer of a friend's friend");
  expect(seen).toMatchObject({ type: "offer", offer: { connections: [{ via: "friend of", person: { name: "Eva" } }] } });

  const asked = cyril.market.request(seen.id, "Koupím za 2000");
  if (!asked.ok) throw new Error(asked.reason);
  const request = await eventually(() => ana.chats.useChats("").requests[0], "the request");
  ana.chats.accept(request.id);
  await eventually(() => chatOf(cyril, request.id)?.phase.type === "open", "an open chat");

  const terms = { price: { amount: "2 000", currency: "CZK" }, sats: null, rate: null, place: "", time: 2_000_000_000, payments: ["bank" as const] };
  expect(cyril.chats.propose(request.id, terms).ok).toBe(true);
  const trade = await eventually(() => {
    const found = chatOf(ana, request.id)?.trade;
    return found?.state === "proposed" && found;
  }, "a proposal");
  expect(ana.chats.agree(request.id, trade.id).ok).toBe(true);
  await eventually(() => chatOf(cyril, request.id)?.trade.state === "agreed", "an agreement");

  expect(ana.reveal.ask(request.id, ["name"]).ok).toBe(true);
  const question = await eventually(() => {
    const found = chatOf(cyril, request.id)?.reveal.question;
    return found?.state === "they asked" && found;
  }, "a question");
  expect((await cyril.reveal.accept(request.id, question.id)).ok).toBe(true);
  await eventually(() => chatOf(ana, request.id)?.reveal.theirs?.name === "Cyril", "Ana knows Cyril");
  await eventually(() => chatOf(cyril, request.id)?.reveal.theirs?.name === "Ana", "Cyril knows Ana");

  for (const person of [ana, eva, cyril]) {
    expect(person.phone.useVerification().step).toBe("number");
    expect(person.app.useStatus().offline).toBe(false);
  }
}, 40_000);

test("an invite of a friend can be the first thing that somebody opens", async () => {
  const [host, guest] = [await newPerson("Dan"), createPerson(servers.config)];
  const link = readInvite(host, true);
  expect(guest.invites.read(link)).toMatchObject({ type: "friend", name: "Dan", problem: null });
  await lookAround(guest);
  expect((await guest.invites.addFriend(link, { nickname: "Dan", myName: "Eliška" })).ok).toBe(true);
  await eventually(() => host.people.usePeople().friends === 1, "a friendship by a link");
});

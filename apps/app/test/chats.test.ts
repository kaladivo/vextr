import { afterAll, beforeAll, expect, test } from "bun:test";
import { signal } from "@preact/signals-core";
import type { StorageHealth } from "@/engine/storage/database";
import { NO_TERMS } from "@/model/trade";
import { createMemoryCloud } from "./support/memory";
import { ask, chatOf, meet, openChat } from "./support/offers";
import { createPerson, eventually, lookAround, reopen } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

async function startChat(options?: Parameters<typeof createPerson>[1]) {
  const [ana, ben] = [createPerson(servers.config, options), createPerson(servers.config)];
  await Promise.all([ana, ben].map(lookAround));
  await meet(ana, ben);
  return { ana, ben, chat: await openChat(ana, ben) };
}

test("text that was not sent waits on this device until the chat ends", async () => {
  const local = new Map();
  const { ana, chat } = await startChat({ local });
  ana.chats.setUnsent(chat, "Zítra v pět");
  const again = await reopen(ana, servers.config, { local });
  expect(again.chats.useUnsent(chat)).toBe("Zítra v pět");
  expect(JSON.stringify([...again.cloud.shared].map(([name, rows]) => [name, ...rows.values()]))).not.toContain("Zítra v pět");
  again.chats.leave(chat);
  await eventually(() => again.chats.useUnsent(chat) === "", "nothing is left");
}, 20_000);

test("an exchange of names is one line in the list, and is read when it was seen", async () => {
  const { ana, ben, chat } = await startChat();
  const rowOf = () => ana.chats.useChats("").chats[0];
  ana.chats.markRead(chat);
  ana.account.setName("Ana");
  ben.account.setName("Ben");
  ben.chats.sendText(chat, "Ahoj", null);
  ben.chats.sendText(chat, "Jak se jmenuješ?", null);
  await eventually(() => rowOf()?.unread === 2, "two messages");
  expect(ana.app.useBadges().chats).toBe(2);
  expect(ana.reveal.ask(chat, ["name"]).ok).toBe(true);
  const question = await eventually(() => {
    const found = chatOf(ben, chat)?.reveal.question;
    return found?.state === "they asked" && found;
  }, "the question");
  await ben.reveal.accept(chat, question.id);
  await eventually(() => chatOf(ana, chat)?.reveal.theirs?.name === "Ben", "the name");
  expect(rowOf()?.preview.type).toBe("revealed");
  expect(chatOf(ana, chat)?.unread).toBe(3);
  ana.chats.markRead(chat);
  expect([chatOf(ana, chat)?.unread, rowOf()?.unread, ana.app.useBadges().chats]).toEqual([0, 0, 0]);
}, 20_000);

test("an app that the system starts without a screen waits for the account and tells what is new", async () => {
  const local = new Map();
  const { ana, ben, chat } = await startChat({ local, overrides: { sleepsInBackground: true } });
  await ana.account.setNotifications(true);
  ana.setActive(false);
  let check = async () => {};
  ben.chats.sendText(chat, "Jsi tam?", null);
  expect(ben.chats.propose(chat, { ...NO_TERMS, place: "Letná" }).ok).toBe(true);
  expect(ben.reveal.ask(chat, ["name"]).ok).toBe(true);
  await eventually(() => ben.chats.useMessages(chat).every(({ delivery }) => delivery !== "sending"), "the messages are out");

  const woken = createPerson(servers.config, {
    cloud: ana.cloud,
    secrets: ana.secrets,
    local,
    overrides: {
      isActive: () => false,
      sleepsInBackground: true,
      runInBackground(run) {
        check = run;
      },
    },
  });
  await check();
  expect(woken.shown.map(({ type }) => type).toSorted()).toEqual(["message", "reveal", "trade"]);

  expect((await woken.account.deleteAccount({ anyway: true })).ok).toBe(true);
  expect(woken.shown).toEqual([]);
}, 40_000);

test("a request that I declined or that nobody can answer any more is not unread", async () => {
  const [ana, ben] = [createPerson(servers.config), createPerson(servers.config)];
  await Promise.all([ana, ben].map(lookAround));
  await meet(ana, ben);
  const [declined, ended] = [await ask(ana, ben, "Kolo"), await ask(ana, ben, "Stůl")];
  expect(ana.app.useBadges().chats).toBe(2);
  ana.chats.decline(declined, null);
  expect(ana.app.useBadges().chats).toBe(1);
  ana.offers.end(chatOf(ana, ended)?.offer.id ?? "");
  expect(ana.app.useBadges().chats).toBe(0);
}, 20_000);

test("a chat shows what the offer says now", async () => {
  const { ana, ben, chat } = await startChat();
  ana.drafts.change(chatOf(ana, chat)?.offer.id ?? "", { title: "Kolo se slevou" });
  ana.drafts.publish(chatOf(ana, chat)?.offer.id ?? "");
  expect(chatOf(ana, chat)?.offer.title).toBe("Kolo se slevou");
  await eventually(() => chatOf(ben, chat)?.offer.title === "Kolo se slevou", "the edit");
});

test("somebody can ask again after their chat is unblocked", async () => {
  const { ana, chat } = await startChat();
  ana.chats.block(chat);
  expect(chatOf(ana, chat)?.phase).toEqual({ type: "blocked" });
  ana.chats.unblock(chat);
  expect(chatOf(ana, chat)?.phase).toEqual({ type: "left", by: "me" });
});

test("a device without room takes no message and sends the others once there is room", async () => {
  const cloud = createMemoryCloud();
  const health = signal<StorageHealth>("fine");
  const openDatabase = async () => ({ ...cloud.open(), health, saved: async () => health.value !== "full" });
  const { ana, ben, chat } = await startChat({ cloud, overrides: { openDatabase } });
  const lastOf = (person: typeof ana) => person.chats.useMessages(chat).at(-1);
  health.value = "full";
  expect(ana.chats.sendText(chat, "Ahoj", null)).toEqual({ ok: false, reason: "no room" });
  expect(ana.chats.propose(chat, { price: { amount: "100", currency: "CZK" }, sats: null, rate: null, place: "", time: null, payments: [] }).ok).toBe(true);
  expect(chatOf(ana, chat)?.unsent.trade).toBe("not saved");
  // Long enough for the pause between two tries to grow.
  await Bun.sleep(7000);
  expect(lastOf(ana)?.delivery).toBe("not saved");
  health.value = "fine";
  await eventually(() => chatOf(ben, chat)?.trade.state === "proposed", "the proposal", 2000);
  await eventually(() => chatOf(ana, chat)?.unsent.trade === null, "it is out");
}, 30_000);

test("nothing looks agreed before it is sent", async () => {
  const { ana, ben, chat } = await startChat();
  expect(ben.chats.propose(chat, { price: { amount: "100", currency: "CZK" }, sats: null, rate: null, place: "", time: null, payments: [] }).ok).toBe(true);
  const trade = await eventually(() => {
    const found = chatOf(ana, chat)?.trade;
    return found?.state === "proposed" && found;
  }, "a proposal");
  await Promise.all(servers.relays.map((relay) => relay.stop()));
  expect(ana.chats.agree(chat, trade.id).ok).toBe(true);
  expect(chatOf(ana, chat)).toMatchObject({ trade: { state: "agreed" }, unsent: { trade: "sending" } });
  await eventually(() => chatOf(ana, chat)?.unsent.trade === "waiting", "no connection", 10_000);
  expect(ana.chats.useMessages(chat).at(-1)).toMatchObject({ content: { event: "agreed" }, delivery: "waiting" });
  for (const relay of servers.relays) relay.restart();
  ana.app.retryConnection();
  ben.app.retryConnection();
  await eventually(() => chatOf(ben, chat)?.trade.state === "agreed", "an agreement", 25_000);
  expect(chatOf(ana, chat)?.unsent.trade).toBeNull();
}, 60_000);

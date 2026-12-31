import { afterAll, beforeAll, expect, test } from "bun:test";
import { NO_TERMS } from "@/model/trade";
import { chatOf, meet, openChat } from "./support/offers";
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
}, 30_000);

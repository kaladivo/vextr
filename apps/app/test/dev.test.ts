import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fill, openApp, stayOnline } from "./dev/engines";
import { planNetwork } from "./dev/network";
import { createEvoluDevice, startSyncRelay } from "./support/evolu";
import { chatOf, offersFor } from "./support/offers";
import { eventually } from "./support/person";
import { startServers } from "./support/servers";

const before = process.cwd();
const folder = mkdtempSync(join(tmpdir(), "vextr-dev-"));
beforeAll(() => process.chdir(folder));
afterAll(() => {
  process.chdir(before);
  rmSync(folder, { recursive: true, force: true });
});

test("a seed always gives the same people, and another one gives others", () => {
  expect(planNetwork(40, 7)).toEqual(planNetwork(40, 7));
  expect(planNetwork(40, 7)).not.toEqual(planNetwork(40, 8));
  const { people } = planNetwork(200);
  expect(people.every(({ index, friends }) => friends.every((friend) => people[friend]?.friends.includes(index)))).toBe(true);
});

test("the planned people meet, post and write, and come back with their recovery keys", async () => {
  const { url } = await startSyncRelay();
  const { config, stop } = await startServers({ syncRelays: [url] });
  const { people, chats } = planNetwork(12, 13);
  await fill({ people, chats }, config);

  const waiting = chats.find(({ answer }) => answer === "none");
  const [guestPlan, hostPlan] = [people[waiting?.guest ?? -1], people[waiting?.host ?? -1]];
  if (!guestPlan || !hostPlan) throw new Error("Nobody waits for an answer");
  const guest = await openApp(guestPlan, config, { openDatabase: createEvoluDevice().open });
  expect(guest.people.usePeople().friends).toBe(guestPlan.friends.length);
  expect(guest.offers.useMyOffers().active.map(({ title }) => title).toSorted()).toEqual(guestPlan.offers.map(({ title }) => title).toSorted());
  const offersOfFriends = guestPlan.friends.flatMap((friend) => people[friend]?.offers ?? []);
  await eventually(() => offersFor(guest).length >= offersOfFriends.length, "the offers of friends");

  const [chat] = guest.chats.useChats("").chats;
  if (!chat) throw new Error("No chat");
  await Bun.sleep(1500);
  expect(chatOf(guest, chat.id)?.phase.type).toBe("asked them");
  const host = await stayOnline(hostPlan, config);
  await eventually(() => chatOf(guest, chat.id)?.phase.type === "open", "an answer from the host, who is online now");
  guest.chats.sendText(chat.id, "Kdy se potkáme?", null);
  await eventually(() => guest.chats.useMessages(chat.id).filter(({ content }) => "text" in content).length > 2, "a reply");
  for (const { account } of [guest, host]) await account.deleteAccount();
  await stop();
}, 60_000);

import { afterAll, beforeAll, expect, test } from "bun:test";
import { ask, chatOf, insideOf, offersFor, publish } from "./support/offers";
import { bringPhone, confirmPhone, createPerson, eventually, lookAround, PICTURE, reopen, type Person } from "./support/person";
import { startServers, type Servers } from "./support/servers";

let servers: Servers;
beforeAll(async () => {
  servers = await startServers();
});
afterAll(() => servers.stop());

const friendsOf = (person: Person) => person.people.useFriends("").flatMap(({ name, isWaiting }) => (isWaiting ? [] : [name]));
const serversOf = (person: Person) => {
  const { directories, photos } = person.network.useNetwork().servers;
  return [...directories, ...photos].map(({ address }) => address);
};

/** The host asks the guest for the number in a new chat. */
async function seesNumber(host: Person, guest: Person, title: string) {
  const chat = await ask(host, guest, title);
  host.chats.accept(chat);
  await eventually(() => chatOf(guest, chat)?.phase.type === "open", "an open chat");
  expect(host.reveal.ask(chat, ["phone"]).ok).toBe(true);
  const question = await eventually(() => {
    const found = chatOf(guest, chat)?.reveal.question;
    return found?.state === "they asked" && found;
  }, "a question");
  expect((await guest.reveal.accept(chat, question.id)).ok).toBe(true);
  await eventually(() => chatOf(host, chat)?.reveal.theirs?.phone?.verified, "a verified number");
}

test("an account from before all servers moved asks for the number again and then works as before", async () => {
  const local = new Map();
  const [ana, eva] = [createPerson(servers.config), createPerson(servers.config, { local })];
  await Promise.all([lookAround(ana), lookAround(eva)]);
  await Promise.all([bringPhone(ana, "601200011", "601200012, Eva\n601200013, Dana"), bringPhone(eva, "601200012", "601200011, Ana")]);
  await eventually(() => friendsOf(ana).includes("Eva") && friendsOf(eva).includes("Ana"), "a friendship");
  const { settings } = await insideOf(ana, servers.config);
  settings.shared.set("directories", servers.config.directories);
  settings.shared.set("photoServers", servers.config.photoServers);
  await ana.drafts.addPhotos("new", [PICTURE]);
  await eventually(() => ana.drafts.useDraft("new")?.draft.photos.every(({ state }) => state === "ready"), "the upload");
  publish(ana, "Kolo", { to: "friends" });
  await eventually(() => offersFor(eva)[0]?.photo, "the offer");
  await seesNumber(eva, ana, "Stan");
  await eva.drafts.addPhotos("new", [PICTURE]);
  const unwanted = await eventually(() => eva.drafts.useDraft("new")?.draft.photos.find(({ state }) => state === "ready")?.id, "another upload");

  const config = await servers.move();
  const isKept = async () => (await fetch(`${config.photoServers[0]}/${unwanted}`, { method: "HEAD" })).ok;
  expect(await isKept()).toBe(true);
  // The old server is gone already, so the deletion waits.
  eva.drafts.removePhoto("new", unwanted);
  ana.setActive(false);
  eva.setActive(false);
  const [newAna, newEva] = [await reopen(ana, config), await reopen(eva, config, { local })];
  const addresses = [...config.directories.map(({ baseUrl }) => baseUrl ?? ""), ...config.photoServers];
  expect(serversOf(newAna)).toEqual(addresses);
  await eventually(() => newAna.network.useNetwork().servers.directories.every(({ status }) => status === "connected"), "the directories");
  for (const end = Date.now() + 8000; Date.now() < end && (await isKept()); ) await Bun.sleep(50);
  expect(await isKept()).toBe(false);

  for (const person of [newAna, newEva]) {
    expect(person.account.useMe().phones).toMatchObject([{ verified: false }]);
    expect(person.people.usePeople().questions).toMatchObject([{ type: "confirm again", reason: "ended", source: "phone" }]);
    expect(person.phone.useVerification().step).toBe("number");
    expect(person.people.usePeople().friends).toBe(1);
  }
  expect(newAna.people.usePeople().connecting).toBe(1);
  const seen = await eventually(() => offersFor(newEva).find(({ title }) => title === "Kolo")?.photo, "the offer from before");
  await eventually(() => newEva.photos.usePhoto(seen).state === "ready", "its photo");

  await confirmPhone(newAna, "601200011");
  expect(newAna.account.useMe().phones).toMatchObject([{ verified: true }]);
  expect(newAna.people.usePeople().questions).toEqual([]);
  // Dana comes only now. Ana finds her without another lookup by hand.
  const dana = createPerson(config);
  await lookAround(dana);
  await bringPhone(dana, "601200013", "601200011, Ana");
  await eventually(() => friendsOf(newAna).includes("Dana") && friendsOf(dana).includes("Ana"), "a friendship after the move");
  expect(friendsOf(newAna).toSorted()).toEqual(["Dana", "Eva"]);
  await confirmPhone(newEva, "601200012");
  await seesNumber(newEva, newAna, "Lampa");
}, 40_000);

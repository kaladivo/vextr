import { bech32 } from "@scure/base";
import { bytesToHex, createLocalSigner, evoluOwnerBytes, KIND, nobleSecp, recoveryKeyToRoot } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { Config } from "@/engine/config";
import type { Device } from "@/engine/device/device";
import { isPicture, photo, pictureUri } from "@/model/demo/data/make";
import { area } from "@/model/demo/data/places";
import type { OfferDraft } from "@/model/drafts";
import type { PickedPhoto } from "@/model/shared";
import { createEvoluDevice } from "../support/evolu";
import { chatOf, offersFor } from "../support/offers";
import { confirmPhone, createPerson, eventually, type Person } from "../support/person";
import type { Network, PlannedOffer, PlannedPerson } from "./network";
import { REPLIES, TONGUES } from "./texts";

/** Hands what this process found out to all others, and returns what all of them found out. */
export type Together = <T>(step: string, found: Readonly<Record<string, T>>) => Promise<Readonly<Record<string, T>>>;
export const alone: Together = async (_step, found) => found;

/** Many apps in one process read the same messages, and curve work is nearly all that costs time. It gives the same result for all. */
function once<T>(compute: (...parts: Uint8Array[]) => T): (...parts: Uint8Array[]) => T {
  const known = new Map<string, T>();
  return (...parts) => {
    const id = parts.map(bytesToHex).join();
    const result = known.get(id) ?? compute(...parts);
    known.set(id, result);
    return result;
  };
}
secp.verify = once(secp.verify as (...parts: Uint8Array[]) => boolean);
secp.sharedX = once(secp.sharedX as (...parts: Uint8Array[]) => Uint8Array);

/** People who use the app at the same time. More would only wait for each other. */
const AT_ONCE = 8;
/** The computer may be busy with other things. */
const PATIENCE = 300_000;
const soon = <T>(read: () => T | null | undefined | false, what: string) => eventually(read, what, PATIENCE);

async function inTurns<T>(all: readonly T[], run: (one: T) => Promise<unknown>): Promise<void> {
  const waiting = all.values();
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (const one of waiting) await run(one);
  }));
}

const picked = (name: string): PickedPhoto => ({ uri: name, width: 640, height: 480 });
const photos: Device["photos"] = {
  async clean({ uri: name }) {
    if (!isPicture(name)) return null;
    const { width, height, blurhash } = photo(name);
    const [, base64 = ""] = pictureUri(name)?.split(",") ?? [];
    return { bytes: Uint8Array.fromBase64(base64), mimeType: "image/webp", width, height, blurhash };
  },
  keep: (name) => name,
  find: () => null,
  forget() {},
  clear() {},
};

/** The app of a planned person, opened with the recovery key. */
export async function openApp(plan: PlannedPerson, config: Config, overrides: Partial<Device> = {}): Promise<Person> {
  const { country } = TONGUES[plan.tongue];
  const person = createPerson(config, { overrides: { region: country, languages: [plan.tongue], photos, ...overrides } });
  await soon(() => person.session.useSession().state === "none", "an empty app");
  const restored = await person.session.restore(plan.recoveryKey);
  if (!restored.ok) throw new Error(restored.reason);
  const step = () => {
    const session = person.session.useSession();
    return session.state === "restoring" ? session.step.type : null;
  };
  const found = await soon(() => {
    const now = step();
    return now !== "searching" && now;
  }, `the account of ${plan.name}`);
  if (found === "unreachable") throw new Error("The sync relay does not answer");
  person.session.finishRestore();
  const started = await soon(() => ["rules", "ready"].find((state) => state === person.session.useSession().state), `the start of ${plan.name}`);
  if (started === "rules") person.session.agreeToRules();
  return person;
}

async function enter(person: Person, plan: PlannedPerson): Promise<void> {
  person.invites.setMyName(plan.name);
  if (plan.portrait) await person.account.setPhoto(picked(plan.portrait));
  if (plan.number) await confirmPhone(person, plan.number);
}

export async function connectNostr({ nostr }: Person, { nostrKey, name }: PlannedPerson): Promise<void> {
  if (!nostrKey) return;
  nostr.signInWithKey(bech32.encodeFromBytes("nsec", nostrKey));
  await soon(() => nostr.useLogin().state === "signed in", `the npub of ${name}`);
}

async function findPeople(person: Person, plan: PlannedPerson): Promise<void> {
  if (plan.contacts.length > 0) {
    const typed = await person.phone.typeContacts(plan.contacts.map(({ name, number }) => `${number}, ${name}`).join("\n"));
    if (!typed.ok) throw new Error(typed.reason);
    person.phone.startLookup();
    await soon(() => person.phone.useLookup().state === "finished", `the lookup of ${plan.name}`);
  }
  if (plan.follows.length > 0) {
    const rows = await soon(() => {
      const follows = person.nostr.useFollows("");
      return follows.state === "ready" && follows.rows.length === plan.follows.length && follows.rows;
    }, `the follows of ${plan.name}`);
    person.nostr.choose(rows.map(({ id }) => id), true);
    const added = await person.nostr.addChosen();
    if (!added.ok) throw new Error(added.reason);
  }
}

function draftOf({ type, side, title, text, price, payments, remote, to }: PlannedOffer, { tongue, town }: PlannedPerson): Partial<OfferDraft> {
  const { currency } = TONGUES[tongue];
  return {
    type, side, title, text, payments, remote,
    price: { mode: "amount", amount: "", min: "", max: "", currency, per: null, premium: 0, ...price },
    inPerson: true,
    areas: [area(town, 10)],
    languages: [tongue],
    audience: { to, clubs: [] },
  };
}

/** Returns the avatar of the offer, which is the same for everybody. The id is not. */
async function publish(person: Person, offer: PlannedOffer, plan: PlannedPerson): Promise<string> {
  person.drafts.change("new", draftOf(offer, plan));
  if (offer.photos.length > 0) await person.drafts.addPhotos("new", offer.photos.map(picked));
  const published = person.drafts.publish("new");
  if (!published.ok) throw new Error(JSON.stringify(published.problems));
  return person.offers.useMyOffers().active.find(({ id }) => id === published.value)?.avatar ?? "";
}

/** What anybody on nostr could have written with another app. */
async function writeNostrProfiles({ people }: Network, [relay]: readonly string[]): Promise<void> {
  const onNostr = people.flatMap(({ name, follows, nostrKey }) => (nostrKey ? [{ name, follows, signer: createLocalSigner(nobleSecp, nostrKey) }] : []));
  const pubkeyOf = (index: number) => {
    const key = people[index]?.nostrKey;
    return key ? [createLocalSigner(nobleSecp, key).publicKey] : [];
  };
  const about = { created_at: Math.floor(Date.now() / 1000) - 86_400 };
  const events = await Promise.all(onNostr.flatMap(({ name, follows, signer }) => [
    signer.signEvent({ ...about, kind: 0, tags: [], content: JSON.stringify({ name }) }),
    signer.signEvent({ ...about, kind: 3, tags: follows.flatMap(pubkeyOf).map((pubkey) => ["p", pubkey]), content: "" }),
  ]));
  const { socket, answers } = await connect(relay);
  for (const event of events) socket.send(JSON.stringify(["EVENT", event]));
  await soon(() => answers.filter((answer) => String(answer).includes("true")).length >= events.length, "the nostr profiles");
  socket.close();
}

async function connect(relay = "") {
  const socket = new WebSocket(relay);
  const answers: unknown[] = [];
  socket.addEventListener("message", ({ data }) => answers.push(data));
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve);
    socket.addEventListener("error", reject);
  });
  return { socket, answers };
}

/** Counts everybody who appears on the inbox relays from now on. */
async function watchRelays({ roles }: Config) {
  const relays = await Promise.all(roles.inbox.map(async (relay) => {
    const { socket, answers } = await connect(relay);
    socket.send(JSON.stringify(["REQ", "new", { kinds: [KIND.discovery], limit: 1 }]));
    await soon(() => answers.some((answer) => String(answer).startsWith('["EOSE"')), "an answer of a relay");
    return { socket, answers, before: answers.length };
  }));
  return {
    show: (identities: number) => soon(() => relays.every(({ answers, before }) => answers.length - before >= identities), "everybody on the relays"),
    close: () => relays.forEach(({ socket }) => socket.close()),
  };
}

/** Puts the account on the sync relay, where a browser or a phone finds it with the recovery key. */
async function store({ cloud }: Person, { recoveryKey }: PlannedPerson, { syncRelays }: Config): Promise<void> {
  const root = recoveryKeyToRoot(recoveryKey);
  if (!root) throw new Error("No recovery key");
  const database = await createEvoluDevice().open(evoluOwnerBytes(root));
  database.useSyncRelays(syncRelays);
  for (const [table, rows] of cloud.shared) {
    if (table.startsWith("_")) continue;
    for (const { id, isDeleted, ...values } of rows.values()) if (isDeleted !== 1) database.write(table, id, values);
  }
  await database.saved();
  const isSynced = () => database.syncRelays.value.length === syncRelays.length && database.syncRelays.value.every(({ state }) => state === "synced");
  await soon(isSynced, "an account on the sync relay");
  await database.destroy();
}

/**
 * The people of `mine` install the app, find each other, post and write. Then their apps are closed, and only what
 * servers keep of them is left. Several processes can share the work.
 */
export async function fill(network: Network, config: Config, { mine = () => true, together = alone }: { readonly mine?: (index: number) => boolean; readonly together?: Together } = {}): Promise<void> {
  const plans = network.people.filter(({ index }) => mine(index));
  const apps = new Map<number, Person>();
  /** Closed, so that nothing is read or sent while the account moves to the sync relay. */
  let isOpen = true;
  const closable = { sleepsInBackground: true, isActive: () => isOpen };
  const appOf = (index: number) => {
    const app = apps.get(index);
    if (!app) throw new Error(`${index} is in another process`);
    return app;
  };

  const relays = await watchRelays(config);
  await together("are about to install the app", {});
  if (mine(0)) await writeNostrProfiles(network, config.profileRelays);
  await inTurns(plans, async (plan) => {
    const person = await openApp(plan, config, closable);
    apps.set(plan.index, person);
    await enter(person, plan);
  });
  await together("have confirmed their numbers", {});
  const numbers = network.people.filter(({ number }) => number).length;
  // Whoever looks for friends before the others can be found would find them only hours later.
  await relays.show(numbers);
  await inTurns(plans, (plan) => connectNostr(appOf(plan.index), plan));
  await relays.show(numbers + network.people.filter(({ nostrKey }) => nostrKey).length);
  relays.close();

  await inTurns(plans, (plan) => findPeople(appOf(plan.index), plan));
  const links = await together("have looked for each other", Object.fromEntries(plans.flatMap(({ index, invited }) => invited.map((guest) => [`${index} ${guest}`, appOf(index).invites.newLink() ?? ""]))));
  for (const [pair, link] of Object.entries(links)) {
    const [host = 0, guest = 0] = pair.split(" ").map(Number);
    if (!mine(guest)) continue;
    const added = await appOf(guest).invites.addFriend(link, { nickname: network.people[host]?.name ?? "", myName: network.people[guest]?.name ?? "" });
    if (!added.ok) throw new Error(added.reason);
  }
  for (const { index, name, friends } of plans) await soon(() => appOf(index).people.usePeople().friends >= friends.length, `all friends of ${name}`);
  await together("are friends", {});

  const published: Record<string, string> = {};
  await inTurns(plans, async (plan) => {
    const person = appOf(plan.index);
    for (const [i, offer] of plan.offers.entries()) published[`${plan.index} ${i}`] = await publish(person, offer, plan);
    await soon(() => person.offers.useMyOffers().active.every(({ publishing }) => publishing.state === "sent"), `the offers of ${plan.name}`);
  });
  const offers = await together("have posted their offers", published);

  const asked: Record<string, string> = {};
  await inTurns(network.chats.filter(({ guest }) => mine(guest)), async ({ guest, host, offer, lines }) => {
    const person = appOf(guest);
    const { id } = await soon(() => offersFor(person).find(({ avatar }) => avatar === offers[`${host} ${offer}`]), "an offer");
    const chat = person.market.request(id, lines[0] ?? "");
    if (!chat.ok) throw new Error(chat.reason);
    asked[`${guest}`] = chat.value;
  });
  const chats = await together("have asked about offers", asked);

  await Promise.all(network.chats.flatMap((chat) => {
    const id = chats[`${chat.guest}`] ?? "";
    return [...(mine(chat.host) ? [talkAsHost(appOf(chat.host), id, chat)] : []), ...(mine(chat.guest) ? [talkAsGuest(appOf(chat.guest), id, chat)] : [])];
  }));
  await together("have written to each other", {});

  isOpen = false;
  for (const app of apps.values()) app.setActive(false);
  await inTurns(plans, (plan) => store(appOf(plan.index), plan, config));
  await together("have their accounts on the sync relay", {});
}

type Talk = Network["chats"][number];
const textsIn = (person: Person, chat: string) => person.chats.useMessages(chat).flatMap(({ content }) => ("text" in content ? [content.text] : []));

/** Every second line, each after the one before has arrived. */
async function say(person: Person, chat: string, lines: readonly string[], isTurn: (i: number) => boolean) {
  for (const [i, line] of lines.entries()) {
    if (i === 0) continue;
    await soon(() => textsIn(person, chat).length >= i, "an answer");
    if (isTurn(i)) person.chats.sendText(chat, line, null);
  }
  await soon(() => textsIn(person, chat).length >= lines.length && person.chats.useMessages(chat).every(({ delivery }) => delivery === null || delivery === "sent"), "the whole chat");
}

async function talkAsHost(host: Person, chat: string, { answer, lines }: Talk): Promise<void> {
  await soon(() => host.chats.useChats("").requests.some(({ id }) => id === chat), "a request");
  if (answer === "none") return;
  if (answer === "declined") host.chats.decline(chat, null);
  else host.chats.accept(chat);
  if (answer === "declined") return void (await soon(() => chatOf(host, chat)?.phase.type === "declined", "a no"));
  await say(host, chat, lines, (i) => i % 2 === 1);
  if (answer !== "agreed") return;
  const trade = await soon(() => {
    const found = chatOf(host, chat)?.trade;
    return found?.state === "proposed" && found;
  }, "a proposal");
  host.chats.agree(chat, trade.id);
}

async function talkAsGuest(guest: Person, chat: string, { answer, lines }: Talk): Promise<void> {
  if (answer === "none") return;
  await soon(() => chatOf(guest, chat)?.phase.type === (answer === "declined" ? "declined" : "open"), "an answer");
  if (answer === "declined") return;
  await say(guest, chat, lines, (i) => i % 2 === 0);
  if (answer !== "agreed") return;
  const inThreeDays = Math.floor(Date.now() / 3_600_000) * 3600 + 3 * 86_400;
  guest.chats.propose(chat, { price: null, sats: null, rate: null, place: "Nádraží", time: inThreeDays, payments: ["cash"] });
  await soon(() => chatOf(guest, chat)?.trade.state === "agreed", "an agreement");
}

const isReply = (text: string | undefined) => Object.values(REPLIES).some((replies) => replies.some((reply) => reply === text));

/** Opens the app of somebody from the sync relay. The person takes every request and answers every message. */
export async function stayOnline(plan: PlannedPerson, config: Config): Promise<Person> {
  const person = await openApp(plan, config, { openDatabase: createEvoluDevice().open });
  const { chats } = person;
  setInterval(() => {
    const { requests, chats: open } = chats.useChats("");
    for (const { id } of requests) chats.accept(id);
    for (const { id, unread } of open) {
      if (unread === 0 || chatOf(person, id)?.phase.type !== "open") continue;
      chats.markRead(id);
      const texts = textsIn(person, id);
      // Two of them would never stop.
      if (isReply(texts.at(-1))) continue;
      const replies = REPLIES[plan.tongue];
      chats.sendText(id, replies[texts.length % replies.length] ?? "", null);
    }
  }, 1000).unref();
  return person;
}

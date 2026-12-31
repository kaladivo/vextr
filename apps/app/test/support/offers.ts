import { chatWrap, hexToBytes, newChatMessage, unixNow, type ChatContent } from "@vextr/core";
import { secp } from "@vextr/native-crypto";
import type { Config } from "@/engine/config";
import { createState } from "@/engine/state";
import { loadTables } from "@/engine/storage/tables";
import { readInvite } from "./invites";
import { eventually, type Person } from "./person";
import type { Servers } from "./servers";

type Audience = { readonly to: "friends" | "friends of friends" | null; readonly clubs?: readonly string[] };

export function publish(person: Person, title: string, audience: Audience): string {
  person.drafts.change("new", {
    type: "service",
    side: "sell",
    title,
    price: { mode: "free", amount: "", min: "", max: "", currency: "CZK", per: null, premium: 0 },
    remote: true,
    audience: { clubs: [], ...audience },
  });
  const published = person.drafts.publish("new");
  if (!published.ok) throw new Error(JSON.stringify(published.problems));
  return published.value;
}

export function createClub(person: Person, name = "Cyklisti"): string {
  const created = person.clubs.create(name);
  if (!created.ok) throw new Error(created.reason);
  return created.value;
}

/** Offers of others in the market. */
export function offersFor(person: Person) {
  person.market.showNew();
  return person.market.useMarket().rows.flatMap((row) => (row.type === "offer" && !row.offer.mine ? [row.offer] : []));
}
export const titles = (person: Person) => offersFor(person).map(({ title }) => title);

/** All offers of mine are with everybody who should see them. */
export const isSent = (person: Person) => person.offers.useMyOffers().active.every(({ publishing }) => publishing.state === "sent");

/** They become friends by QR code. */
export async function meet(host: Person, guest: Person, names: { readonly host: string; readonly guest: string } = { host: "Host", guest: "Guest" }) {
  const friends = () => host.people.usePeople().friends + guest.people.usePeople().friends;
  const before = friends();
  host.invites.setMyName(names.host);
  const added = await guest.invites.addFriend(readInvite(host), { nickname: names.host, myName: names.guest });
  if (!added.ok) throw new Error(added.reason);
  await eventually(() => friends() === before + 2, "a friendship by QR code");
}

export const chatOf = (person: Person, id: string) => {
  const page = person.chats.useChat(id);
  return page.state === "ready" ? page.chat : null;
};

/** The guest asks about a new offer of the host. */
export async function ask(host: Person, guest: Person, title = "Kolo"): Promise<string> {
  publish(host, title, { to: "friends" });
  const offer = await eventually(() => offersFor(guest).find((one) => one.title === title), "the offer");
  const asked = guest.market.request(offer.id, "Ahoj");
  if (!asked.ok) throw new Error(asked.reason);
  await eventually(() => host.chats.useChats("").requests.some(({ id }) => id === asked.value), "the request");
  return asked.value;
}

export async function openChat(host: Person, guest: Person, title?: string): Promise<string> {
  const id = await ask(host, guest, title);
  host.chats.accept(id);
  await eventually(() => chatOf(guest, id)?.phase.type === "open", "an open chat");
  return id;
}

/** The tables and keys of a person, opened a second time. */
export async function insideOf({ cloud, secrets }: Person, config: Config, local?: Parameters<Person["cloud"]["open"]>[0]) {
  const state = createState(config);
  state.database.value = cloud.open(local);
  state.root.value = hexToBytes(secrets.get("vextr.root") ?? "");
  await loadTables(state.tables, state.requiredDatabase());
  return state;
}

/** What a modified app of the guest writes into a chat. */
export async function forge(guest: Person, { config, relays }: Servers, chatId: string, contents: readonly ChatContent[]) {
  const { tables, keys } = await insideOf(guest, config);
  const chat = tables.chat.get(chatId);
  if (!chat) throw new Error("No such chat");
  const me = keys.request(chat.offer);
  const pair = { offer: chat.offer, request: chat.request };
  const known = [...tables.message.rows().values()].filter((row) => row.chat === chatId).map(({ message }) => message);
  for (const content of contents) {
    const message = newChatMessage(content, { me: me.pk, pair, known, now: unixNow() });
    known.push(message);
    for (const relay of relays) relay.store(chatWrap(secp, message, me, pair, unixNow()));
  }
}

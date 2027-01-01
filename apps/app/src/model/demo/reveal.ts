import { done, fail, succeed } from "../outcome";
import type { MyDetails, RevealedPerson, RevealField, RevealModel } from "../reveal";
import type { Id } from "../shared";
import { changeChat, withEvent } from "./chats";
import { newId, photo } from "./data/make";
import type { DemoState, StoredChat } from "./state";
import { getState, later, update, useDemo, wait } from "./store";

function myDetails({ me }: DemoState): MyDetails {
  const main = me.phones.find(({ isMain, verified }) => isMain && verified);
  return { name: me.name, photo: me.photo, phone: main?.number ?? null, npub: me.nostr?.npub ?? null };
}

const THEIRS: RevealedPerson = {
  name: "Ondřej",
  photo: photo("ondrej"),
  phone: { number: "+420 777 000 091", verified: true },
  npub: { npub: `npub1demoondrej${"0".repeat(44)}7k3p`, verified: false },
};

const findChat = (id: Id) => getState().chats.find((chat) => chat.id === id);

/** They show the fields that were agreed on. */
function showTheirs({ person, reveal: { theirs, ...rest }, messages, unread }: StoredChat, fields: readonly RevealField[]): Partial<StoredChat> {
  const all: RevealedPerson = {
    name: fields.includes("name") ? THEIRS.name : (theirs?.name ?? null),
    photo: fields.includes("photo") ? THEIRS.photo : (theirs?.photo ?? null),
    phone: fields.includes("phone") ? THEIRS.phone : (theirs?.phone ?? null),
    npub: fields.includes("npub") ? THEIRS.npub : (theirs?.npub ?? null),
  };
  return {
    person: { ...person, known: { name: all.name, photo: all.photo } },
    reveal: {
      ...rest,
      question: { state: "none" },
      sent: [...new Set([...rest.sent, ...fields])],
      theirs: all,
      friendship: rest.friendship === "friends" ? "friends" : all.phone || all.npub ? "possible" : "needs phone or npub",
    },
    messages: withEvent(messages, { type: "event", event: "revealed" }),
    unread: unread + 1,
  };
}

function ask(chatId: Id, fields: readonly RevealField[]) {
  if (fields.length === 0) return fail("nothing chosen");
  if (hasMissing(fields)) return fail("not set");
  const question = { state: "you asked", fields } as const;
  changeChat(chatId, ({ reveal: current }) => ({ reveal: { ...current, question } }));
  later(4000, () =>
    changeChat(chatId, (chat) => (chat.reveal.question === question ? showTheirs(chat, fields) : {})),
  );
  return done;
}

function hasMissing(fields: readonly RevealField[]) {
  const details = myDetails(getState());
  return fields.some((field) => details[field] === null);
}

function questionOf(chatId: Id, questionId: Id) {
  const question = findChat(chatId)?.reveal.question;
  return question?.state === "they asked" && question.id === questionId ? question : null;
}

export const reveal: RevealModel = {
  useMyDetails: () => useDemo(myDetails),
  ask,
  async accept(chatId, questionId) {
    const question = questionOf(chatId, questionId);
    if (!question) return fail("question changed");
    const { fields } = question;
    if (hasMissing(fields)) return fail("not set");
    if (fields.includes("npub") && !getState().me.nostr?.isReachable) return fail("signer unreachable");
    await wait(500);
    const waiting = { state: "waiting for theirs", fields } as const;
    changeChat(chatId, ({ reveal: current }) => ({
      reveal: { ...current, question: waiting, sent: [...new Set([...current.sent, ...fields])] },
      unread: 0,
    }));
    later(4000, () => changeChat(chatId, (chat) => (chat.reveal.question === waiting ? showTheirs(chat, fields) : {})));
    return done;
  },
  askInstead: (chatId, questionId, fields) => (questionOf(chatId, questionId) ? ask(chatId, fields) : fail("question changed")),
  decline(chatId, questionId) {
    if (questionOf(chatId, questionId)) {
      changeChat(chatId, ({ reveal: current }) => ({ reveal: { ...current, question: { state: "none" } }, unread: 0 }));
    }
  },
  addAsFriend(chatId, name) {
    const current = findChat(chatId)?.reveal;
    if (current?.friendship === "friends") return fail("already friends");
    const { phone = null, npub = null } = current?.theirs ?? {};
    if (!phone && !npub) return fail("needs phone or npub");
    const id = newId("friend");
    update(({ people }) => ({
      people: [
        ...people,
        {
          id,
          name: name.trim() || (current?.theirs?.name ?? ""),
          number: phone?.number ?? null,
          npub: npub?.npub ?? null,
          leftOut: false,
          connects: phone !== null,
          friend: { sources: [phone ? "phone" : "nostr"], isWaiting: true, friendStep: null },
        },
      ],
    }));
    changeChat(chatId, (chat) => ({ reveal: { ...chat.reveal, friendship: "friends" } }));
    return succeed(id);
  },
};

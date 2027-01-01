import { byName, sorted } from "../list";
import type { Page } from "../market";
import { type ConnectingRow, type Friend, type FriendRow, friendsFirst, type People, type PeopleModel, reachOf } from "../people";
import { matches } from "../search";
import type { Id } from "../shared";
import { newId } from "./data/make";
import type { DemoState, StoredPerson } from "./state";
import { getState, update, useDemo } from "./store";

const friendRow = ({ id, name, leftOut, friend }: StoredPerson): FriendRow[] =>
  friend ? [{ id, name, leftOut, sources: friend.sources, isWaiting: friend.isWaiting }] : [];

const connectingRow = ({ id, name, number, leftOut, connects, friend }: StoredPerson): ConnectingRow[] =>
  connects && !friend && number !== null ? [{ id, name, number, leftOut }] : [];

export const reach = ({ people: all }: DemoState) =>
  reachOf(all.flatMap(({ friend, leftOut }) => (friend && !friend.isWaiting && !leftOut ? [friend.friendStep] : [])));

const overview = (state: DemoState): People => ({
  friends: state.people.flatMap(friendRow).filter(({ isWaiting }) => !isWaiting).length,
  connecting: state.people.flatMap(connectingRow).filter(({ leftOut }) => !leftOut).length,
  reach: reach(state),
  questions: state.questions,
});

function friends({ people: all }: DemoState, search: string) {
  return sorted(all.flatMap(friendRow), friendsFirst).filter(({ name }) => matches(search, [name]));
}

function connecting({ people: all }: DemoState, search: string) {
  const found = all.flatMap(connectingRow).filter(({ name, number }) => matches(search, [name, number, number.replace(/\s/g, "")]));
  return sorted(found, (a, b) => Number(b.leftOut) - Number(a.leftOut) || byName(a, b));
}

function friendPage({ people: all, questions, isLoading }: DemoState, id: Id): Page<"friend", Friend> {
  const person = all.find((item) => item.id === id);
  const [row] = person ? friendRow(person) : [];
  if (!person || !row) return { state: isLoading ? "loading" : "gone" };
  const values = { phone: person.number, nostr: person.npub, qr: null };
  return {
    state: "ready",
    friend: {
      ...row,
      details: row.sources.map((source) => ({ source, value: values[source] })),
      phone: person.number,
      question: questions.find((question) => question.type === "new key" && question.friend.id === id) ?? null,
    },
  };
}

const blockedByName = ({ blocked }: DemoState) => sorted(blocked, byName);

const changePerson = (id: Id, change: Partial<StoredPerson>) =>
  update(({ people: all }) => ({ people: all.map((person) => (person.id === id ? { ...person, ...change } : person)) }));

/** A saved number stays in the phone. */
const remove = (id: Id) =>
  update(({ people: all }) => ({
    people: all.flatMap((person) => (person.id !== id ? [person] : person.number === null ? [] : [{ ...person, friend: null, leftOut: true }])),
  }));

export const people: PeopleModel = {
  usePeople: () => useDemo(overview),
  useFriends: (search) => useDemo(friends, search),
  useConnecting: (search) => useDemo(connecting, search),
  useFriend: (id) => useDemo(friendPage, id),
  answer(questionId, yes) {
    const question = getState().questions.find(({ id }) => id === questionId);
    update(({ questions }) => ({ questions: questions.filter((other) => other !== question) }));
    if (question?.type === "new key" && !yes) remove(question.friend.id);
    if (question?.type !== "late code" || !yes) return;
    const { name } = question;
    const friend = { sources: ["qr"] as const, isWaiting: false, friendStep: null };
    update(({ people: all }) => ({
      people: [...all, { id: newId("friend"), name, number: null, npub: null, leftOut: false, connects: false, friend }],
    }));
  },
  rename: (id, name) => changePerson(id, { name: name.trim() }),
  leaveOut: (id, leftOut) => changePerson(id, { leftOut }),
  remove,
  block(id) {
    const person = getState().people.find((item) => item.id === id);
    if (!person) return;
    update(({ people: all, blocked }) => ({ people: all.filter((other) => other !== person), blocked: [...blocked, { id, name: person.name }] }));
  },
  useBlocked: () => useDemo(blockedByName),
  unblock: (id) => update(({ blocked }) => ({ blocked: blocked.filter((person) => person.id !== id) })),
  resetCircle() {},
};

import { batch, computed } from "@preact/signals-core";
import { isMutual, MAX_NAME } from "@vextr/core";
import { byName, sorted } from "@/model/list";
import type { Page } from "@/model/market";
import type { ConnectingRow, Friend, FriendRow, FriendSource, People, PeopleModel } from "@/model/people";
import { matches } from "@/model/search";
import type { Parts } from "../parts";
import type { ChatsView } from "./chats";
import { formatNumber } from "@/model/phoneNumbers";
import { useValue, view, viewOf } from "../reactive";
import type { Person } from "../state";
import { rowId } from "../storage/tables";

export function createPeople({ state, friends, checks, chatsState, reveal }: Parts, { close }: ChatsView) {
  const { people, peopleById, tables } = state;

  function friendRow({ id, name, identifier, leftOut, friend }: Person): FriendRow[] {
    if (!friend) return [];
    const source: FriendSource = !identifier ? "qr" : identifier.startsWith("tel:") ? "phone" : "nostr";
    return [{ id, name, leftOut, sources: [source], isWaiting: !isMutual(friend) }];
  }
  const connectingRow = ({ id, name, number, leftOut, connects, friend }: Person): ConnectingRow[] =>
    connects && !friend && number ? [{ id, name, number: formatNumber(number), leftOut }] : [];

  const friendRows = computed(() => sorted(people.value.flatMap(friendRow), byName));
  const connectingRows = computed(() =>
    sorted(people.value.flatMap(connectingRow), (a, b) => Number(b.leftOut) - Number(a.leftOut) || byName(a, b)),
  );

  const overview = view((): People => ({
    friends: friendRows.value.filter(({ isWaiting }) => !isWaiting).length,
    connecting: connectingRows.value.filter(({ leftOut }) => !leftOut).length,
    questions: [...checks.questions.value, ...friends.questions.value],
  }));
  const friendsOf = viewOf((search: string) => friendRows.value.filter(({ name }) => matches(search, [name])));
  const connectingOf = viewOf((search: string) =>
    connectingRows.value.filter(({ name, number }) => matches(search, [name, number, number.replace(/\s/g, "")])),
  );

  /** One row for everybody, also for people who had several keys. */
  const blocked = view(() => {
    const rows = [...tables.friend.rows().values()].filter((row) => row.blocked);
    const byPerson = new Map(rows.map((row) => [row.identifier ?? row.peer, row]));
    const nameOf = ({ name, identifier }: (typeof rows)[number]) => name || (identifier && tables.contact.get(rowId(identifier))?.name) || "";
    return sorted([...byPerson.values()].map((row) => ({ id: row.id, name: nameOf(row) })), byName);
  });

  const pageOf = viewOf((id: string): Page<"friend", Friend> => {
    const person = peopleById.value.get(id);
    const [row] = person ? friendRow(person) : [];
    if (!person || !row) return { state: "gone" };
    const phone = person.number && formatNumber(person.number);
    const values = { phone, nostr: person.npub, qr: null };
    const question = friends.questions.value.find((item) => item.type === "new key" && item.friend.id === id);
    return {
      state: "ready",
      friend: { ...row, details: row.sources.map((source) => ({ source, value: values[source] })), phone, question: question ?? null },
    };
  });

  function leaveOut(id: string, leftOut: boolean) {
    const person = peopleById.peek().get(id);
    if (tables.contact.get(id)) tables.contact.change(id, { leftOut });
    else if (person?.friend) tables.friend.change(rowId(person.friend.peer), { leftOut });
  }

  const model: PeopleModel = {
    usePeople: () => useValue(overview),
    useFriends: (search) => useValue(friendsOf(search)),
    useConnecting: (search) => useValue(connectingOf(search)),
    useFriend: (id) => useValue(pageOf(id)),
    answer(questionId, yes) {
      if (!yes) checks.postpone(questionId);
      friends.answer(questionId, yes);
    },
    rename(id, typed) {
      const name = typed.trim().slice(0, MAX_NAME);
      const friend = peopleById.peek().get(id)?.friend;
      if (friend) tables.friend.change(rowId(friend.peer), { name });
      else if (name) tables.contact.change(id, { name });
    },
    leaveOut,
    remove(id) {
      const friend = peopleById.peek().get(id)?.friend;
      if (friend) friends.remove(friend);
    },
    block(id) {
      const friend = peopleById.peek().get(id)?.friend;
      if (!friend) return;
      const { identifier } = friend;
      const chats = [...chatsState.chats.peek().values()].filter((chat) => identifier && reveal.theirsOf(chat)?.identifiers.includes(identifier));
      batch(() => {
        for (const chat of chats) close(chat.id);
        friends.setBlocked(friend, true);
      });
    },
    useBlocked: () => useValue(blocked),
    unblock(id) {
      const friend = tables.friend.get(id);
      if (friend) friends.setBlocked(friend, false);
    },
    resetCircle: friends.newCircle,
  };
  return { model };
}

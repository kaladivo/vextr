import type { Page } from "./market";
import type { Id, NamedPerson } from "./shared";

export type FriendSource = "phone" | "nostr" | "qr";

export type FriendRow = NamedPerson & {
  readonly sources: readonly FriendSource[];
  /** I added them. They have not added me yet, so nothing goes to them. */
  readonly isWaiting: boolean;
  readonly leftOut: boolean;
};

/** Needs a yes or a no. */
export type FriendQuestion =
  /** "Did Eva change her phone?" A yes gives my circle to the new key. */
  | { readonly type: "new key"; readonly id: Id; readonly friend: NamedPerson; readonly source: "phone" | "nostr" }
  /** Somebody used my QR code long after I showed it. `name` is what they call themselves. */
  | { readonly type: "late code"; readonly id: Id; readonly name: string };

export type Friend = FriendRow & {
  /** Null for a QR code, which has nothing to show. */
  readonly details: readonly { readonly source: FriendSource; readonly value: string | null }[];
  /** Null for a friend without a saved number. */
  readonly phone: string | null;
  readonly question: FriendQuestion | null;
};

/** A saved number of somebody who is not on Vextr and still connects me to others. */
export type ConnectingRow = NamedPerson & { readonly number: string; readonly leftOut: boolean };

export type People = {
  /** Without those who have not added me yet. */
  readonly friends: number;
  /** Without the ones I left out. */
  readonly connecting: number;
  readonly questions: readonly FriendQuestion[];
};

export type PeopleModel = {
  usePeople(): People;
  /** By name. */
  useFriends(search: string): readonly FriendRow[];
  /** Left out ones first, then by name. */
  useConnecting(search: string): readonly ConnectingRow[];
  useFriend(id: Id): Page<"friend", Friend>;
  answer(questionId: Id, yes: boolean): void;
  rename(id: Id, name: string): void;
  /** My offers no longer go through this friend or contact. Theirs still reach me. */
  leaveOut(id: Id, leftOut: boolean): void;
  /** Starts a new circle. The new one goes to everyone else. */
  remove(id: Id): void;
  /** Like `remove`, and the person can never come back to this account. */
  block(id: Id): void;
  resetCircle(): void;
};

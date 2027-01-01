import { byName } from "./list";
import type { Page } from "./market";
import type { Id, NamedPerson } from "./shared";

export type FriendSource = "phone" | "nostr" | "qr";

export type FriendRow = NamedPerson & {
  readonly sources: readonly FriendSource[];
  /** I added them. Their app has not answered yet, so nothing goes to them. */
  readonly isWaiting: boolean;
  readonly leftOut: boolean;
};

/** By name, those who have not answered last. */
export const friendsFirst = (a: FriendRow, b: FriendRow) => Number(a.isWaiting) - Number(b.isWaiting) || byName(a, b);

/** Needs a yes or a no. */
export type FriendQuestion =
  /** "Did Eva change her phone?" A yes gives my circle to the new key. */
  | { readonly type: "new key"; readonly id: Id; readonly friend: NamedPerson; readonly source: "phone" | "nostr" }
  /** Somebody used my QR code long after I showed it. `name` is what they call themselves. */
  | { readonly type: "late code"; readonly id: Id; readonly name: string }
  /**
   * About me: somebody else confirmed my number or npub, or my own confirmation runs out for good or has ended. A no puts
   * it off for two weeks.
   * After a yes, open the page where it is confirmed. `value` is the number or the npub.
   */
  | {
      readonly type: "confirm again";
      readonly id: Id;
      readonly reason: "somebody else" | "runs out" | "ended";
      readonly source: "phone" | "nostr";
      readonly value: string;
    };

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
  /** Without those who have not answered yet. */
  readonly friends: number;
  /** Without the ones I left out. */
  readonly connecting: number;
  /** See `reachOf`. */
  readonly reach: number | null;
  readonly questions: readonly FriendQuestion[];
};

/**
 * About how many people an offer for friends of friends can reach through my friends. Each friend tells how many friends
 * they have, which counts me but not them, so the number also stands for them and their friends without me. Friends in
 * common count more than once. Null while no friend told a number.
 */
export function reachOf(friendSteps: readonly (number | null)[]): number | null {
  if (friendSteps.every((step) => step === null)) return null;
  const sum = friendSteps.reduce<number>((total, step) => total + (step ?? 1), 0);
  const precision = sum < 100 ? 5 : 10;
  return Math.ceil(sum / precision) * precision;
}

export type PeopleModel = {
  usePeople(): People;
  /** Those who have not answered last, then by name. */
  useFriends(search: string): readonly FriendRow[];
  /** Left out ones first, then by name. */
  useConnecting(search: string): readonly ConnectingRow[];
  useFriend(id: Id): Page<"friend", Friend>;
  answer(questionId: Id, yes: boolean): void;
  rename(id: Id, name: string): void;
  /** My offers no longer go through this friend or contact. Theirs still reach me. */
  leaveOut(id: Id, leftOut: boolean): void;
  /** Starts a new circle for everyone else. The person comes back with a new code, or when I add them again. */
  remove(id: Id): void;
  /** Like `remove`, and nothing brings the person back before `unblock`. Also blocks chats in which they proved who they are. */
  block(id: Id): void;
  /** By name. */
  useBlocked(): readonly NamedPerson[];
  /** Makes them somebody I removed. */
  unblock(id: Id): void;
  resetCircle(): void;
};

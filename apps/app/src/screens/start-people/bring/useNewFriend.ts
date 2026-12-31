import { useState } from "react";
import { type Invite, model, type NamedPerson, useMyCode } from "@/model";
import type { FriendProblem } from "./friendWords";

export type FriendInvite = Extract<Invite, { type: "friend" }>;

/** The two names for somebody new: mine for them, and the one they see for me. */
export const useNewFriend = (invite: FriendInvite | null, onAdded: (friend: NamedPerson) => void) => {
  const myCode = useMyCode();
  const [nickname, setNickname] = useState<string | null>(null);
  const [myName, setMyName] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [failure, setFailure] = useState<FriendProblem | null>(null);

  const names = {
    nickname: nickname ?? invite?.name ?? "",
    myName: myName ?? (myCode.state === "needs name" ? "" : myCode.name),
  };
  return {
    ...names,
    setNickname,
    setMyName,
    isAdding,
    problem: failure ?? invite?.problem ?? null,
    canAdd: names.nickname.trim() !== "" && names.myName.trim() !== "",
    add: async () => {
      if (!invite) return;
      setIsAdding(true);
      const outcome = await model.invites.addFriend(invite.link, names);
      await model.app.saved();
      setIsAdding(false);
      if (!outcome.ok) return setFailure(outcome.reason);
      setNickname(null);
      onAdded(outcome.value);
    },
    forget: () => {
      setNickname(null);
      setFailure(null);
    },
  };
};

export type NewFriend = ReturnType<typeof useNewFriend>;

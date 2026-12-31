import { useState } from "react";
import { useI18n } from "@/i18n";
import { type NamedPerson, useFriend } from "@/model";

export type FriendProblem = "unknown" | "expired" | "own code" | "blocked" | "no name";

/** Why somebody cannot be added. */
export const useFriendProblemWords = () => {
  const { t } = useI18n();
  return (problem: FriendProblem) =>
    ({
      unknown: t("bringPeople.qr.errors.invalidCode"),
      expired: t("bringPeople.qr.errors.expiredCode"),
      "own code": t("bringPeople.qr.errors.ownCode"),
      blocked: t("bringPeople.qr.errors.blocked"),
      "no name": t("bringPeople.qr.nicknameHelper"),
    })[problem];
};

/** What to say about somebody I just added, or who was in my list already. */
export const useFriendStatus = ({ id, name }: NamedPerson) => {
  const { t } = useI18n();
  const page = useFriend(id);
  const isWaiting = page.state === "ready" && page.friend.isWaiting;
  const [wasFriend] = useState(!isWaiting);
  if (isWaiting) return { title: t("bringPeople.qr.waiting.title", { name }), body: t("bringPeople.qr.waiting.body", { name }) };
  if (wasFriend) return { title: t("bringPeople.qr.alreadyFriends", { name }) };
  return { title: t("bringPeople.qr.success.title"), body: t("bringPeople.qr.success.body", { name }) };
};

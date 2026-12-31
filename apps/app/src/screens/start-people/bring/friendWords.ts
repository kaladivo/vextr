import { useI18n } from "@/i18n";

export type FriendProblem = "unknown" | "expired" | "own code" | "already friends" | "blocked" | "no name";

/** Why somebody cannot be added. */
export const useFriendProblemWords = () => {
  const { t } = useI18n();
  return (problem: FriendProblem) =>
    ({
      unknown: t("bringPeople.qr.errors.invalidCode"),
      expired: t("bringPeople.qr.errors.expiredCode"),
      "own code": t("bringPeople.qr.errors.ownCode"),
      "already friends": t("bringPeople.qr.alreadyFriends"),
      blocked: t("bringPeople.qr.errors.blocked"),
      "no name": t("bringPeople.qr.confirm.nicknameHelper"),
    })[problem];
};

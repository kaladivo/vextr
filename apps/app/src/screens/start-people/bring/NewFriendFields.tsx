import { useI18n } from "@/i18n";
import { Field } from "@/ui/Field";
import { Joined } from "@/ui/Joined";
import { ErrorLine, InfoRow } from "@/ui/Notes";
import { nameInput } from "../parts/nameInput";
import { useFriendProblemWords } from "./friendWords";
import type { NewFriend } from "./useNewFriend";

export const MAX_NICKNAME = 60;

export function NewFriendFields({ friend }: { readonly friend: NewFriend }) {
  const { t } = useI18n();
  const problemWords = useFriendProblemWords();
  const problem = friend.problem && <ErrorLine>{problemWords(friend.problem)}</ErrorLine>;
  // With any other problem nobody can be added, whatever the names are.
  if (problem && friend.problem !== "no name") return problem;
  return (
    <>
      <Joined>
        <Field
          label={t("bringPeople.qr.confirm.yourNicknameLabel")}
          placeholder={t("people.friendDetail.nicknamePlaceholder")}
          value={friend.nickname}
          onChange={friend.setNickname}
          maxLength={MAX_NICKNAME}
          {...nameInput}
        />
        <Field
          label={t("bringPeople.qr.confirm.myNicknameLabel")}
          placeholder={t("bringPeople.qr.nicknamePlaceholder")}
          value={friend.myName}
          onChange={friend.setMyName}
          maxLength={MAX_NICKNAME}
          {...nameInput}
        />
      </Joined>
      <InfoRow icon="hidden">{t("bringPeople.qr.nicknameHelper")}</InfoRow>
      {problem}
    </>
  );
}

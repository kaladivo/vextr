import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type FriendQuestion, model } from "@/model";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { Initials } from "@/ui/Photo";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";

const CONFIRM_AGAIN = {
  "somebody else": { phone: "people.confirmAgain.taken", nostr: "people.confirmAgain.nostrTaken" },
  "runs out": { phone: "people.confirmAgain.runsOut", nostr: "people.confirmAgain.nostrRunsOut" },
  ended: { phone: "people.confirmAgain.ended", nostr: "people.confirmAgain.nostrEnded" },
} as const;

const useQuestionWords = (question: FriendQuestion) => {
  const { t } = useI18n();
  if (question.type === "late code")
    return {
      name: question.name,
      title: t("bringPeople.qr.confirm.title", { name: question.name }),
      body: t("people.qrRequest.lateCode"),
      yes: t("bringPeople.qr.confirm.addButton"),
      no: t("common.actions.no"),
    };
  if (question.type === "confirm again") {
    const { value, source, reason } = question;
    const isPhone = source === "phone";
    return {
      name: null,
      title: isPhone ? t("people.confirmAgain.title", { number: value }) : t("people.confirmAgain.nostrTitle"),
      body: t(CONFIRM_AGAIN[reason][source]),
      yes: isPhone ? t("people.confirmAgain.confirm") : t("people.confirmAgain.openAccount"),
      no: t("people.confirmAgain.later"),
    };
  }
  const { name } = question.friend;
  const isPhone = question.source === "phone";
  return {
    name,
    title: isPhone ? t("people.keyChange.title", { name }) : t("people.keyChange.nostrTitle", { name }),
    body: isPhone ? t("people.keyChange.body", { name }) : t("people.keyChange.nostrBody", { name }),
    yes: t("people.keyChange.confirm"),
    no: t("people.keyChange.reject"),
  };
};

/** Neither answer is orange, because the app does not know which one is right. */
export function QuestionCard({
  question,
  onAnswer,
}: {
  readonly question: FriendQuestion;
  readonly onAnswer?: (yes: boolean) => void;
}) {
  const { name, title, body, yes, no } = useQuestionWords(question);
  const router = useRouter();
  const answer = (isYes: boolean) => {
    model.people.answer(question.id, isYes);
    if (isYes && question.type === "confirm again")
      router.push(question.source === "phone" ? "/bring/phone?from=account" : "/account/me");
    onAnswer?.(isYes);
  };
  return (
    <Tile style={styles.card}>
      <View style={styles.head}>
        {name === null ? <Icon name="alert" size={24} colour="warn" /> : <Initials name={name} />}
        <View style={styles.words}>
          <Text variant="large" strong>
            {title}
          </Text>
          <Text variant="meta" colour="ink2">
            {body}
          </Text>
        </View>
      </View>
      <View style={styles.answers}>
        <Button small grow kind="raised" label={yes} onPress={() => answer(true)} />
        <Button small grow kind="raised" label={no} onPress={() => answer(false)} />
      </View>
    </Tile>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12, marginBottom: 8 },
  head: { flexDirection: "row", gap: 12 },
  words: { flex: 1, minWidth: 0, gap: 2 },
  answers: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

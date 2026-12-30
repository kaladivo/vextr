import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type FriendQuestion, model } from "@/model";
import { Button } from "@/ui/Button";
import { Initials } from "@/ui/Photo";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";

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
  const answer = (isYes: boolean) => {
    model.people.answer(question.id, isYes);
    onAnswer?.(isYes);
  };
  return (
    <Tile style={styles.card}>
      <View style={styles.head}>
        <Initials name={name} />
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

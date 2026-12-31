import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";

const problems = {
  "offers not ended": "account.deleteAccount.offersNotEnded",
  "number not withdrawn": "account.deleteAccount.numberNotWithdrawn",
} as const;

/** Deleting goes back to Welcome by itself, because the session ends. */
export function DeleteAccountScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  const [typed, setTyped] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [problem, setProblem] = useState<"offers not ended" | "number not withdrawn" | null>(null);
  const word = t("account.deleteAccount.confirmWord");
  const isConfirmed = typed.trim().toLowerCase() === word.toLowerCase();
  const remove = async (anyway = false) => {
    setIsDeleting(true);
    const outcome = await model.account.deleteAccount({ anyway });
    setIsDeleting(false);
    setProblem(outcome.ok ? null : outcome.reason);
  };
  return (
    <Screen
      header={<BackHeader title={t("account.deleteAccount.action")} onBack={goBack} />}
      footer={
        <>
          {problem && (
            <Button label={t("common.actions.retry")} disabled={!isConfirmed} busy={isDeleting} onPress={() => void remove()} />
          )}
          <Button
            kind="quiet"
            danger
            label={t(problem ? "account.deleteAccount.deleteAnyway" : "account.deleteAccount.confirmButton")}
            disabled={!isConfirmed || (isDeleting && problem !== null)}
            busy={isDeleting && problem === null}
            onPress={() => void remove(problem !== null)}
          />
        </>
      }
    >
      <Intro title={t("account.deleteAccount.confirmTitle")}>{t("account.deleteAccount.confirmBody")}</Intro>
      <Field
        label={t("account.deleteAccount.confirmInputLabel", { word })}
        value={typed}
        onChange={setTyped}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
      />
      {problem && (
        <View style={styles.stuck}>
          <ErrorLine>{t(problems[problem])}</ErrorLine>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ stuck: { paddingTop: 4 } });

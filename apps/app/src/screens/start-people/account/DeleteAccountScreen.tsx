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

/** Deleting goes back to Welcome by itself, because the session ends. */
export function DeleteAccountScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  const [typed, setTyped] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const word = t("account.deleteAccount.confirmWord");
  const isConfirmed = typed.trim().toLowerCase() === word.toLowerCase();
  const remove = async () => {
    setIsDeleting(true);
    const outcome = await model.account.deleteAccount({ anyway: isStuck });
    setIsDeleting(false);
    setIsStuck(!outcome.ok);
  };
  return (
    <Screen
      header={<BackHeader title={t("account.deleteAccount.action")} onBack={goBack} />}
      footer={
        <Button
          kind="quiet"
          danger
          label={isStuck ? t("account.deleteAccount.deleteAnyway") : t("account.deleteAccount.confirmButton")}
          disabled={!isConfirmed}
          busy={isDeleting}
          onPress={() => void remove()}
        />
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
      {isStuck && (
        <View style={styles.stuck}>
          <ErrorLine>{t("account.deleteAccount.offersNotEnded")}</ErrorLine>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ stuck: { paddingTop: 4 } });

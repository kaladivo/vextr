import { getStringAsync } from "expo-clipboard";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, InfoRow, Intro } from "@/ui/Notes";
import { RecoveryKeyForm } from "./RecoveryKeyForm";
import { StartFrame } from "./StartFrame";

export function RestoreScreen() {
  const { t } = useI18n();
  const goBack = useGoBack("/welcome");
  const [key, setKey] = useState("");
  const [isVisible, setIsVisible] = useState(false);
  const [isInvalid, setIsInvalid] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  const canRestore = key !== "" && !isInvalid && !isChecking;

  const change = (text: string) => {
    setKey(text.replace(/\s/g, "").toLowerCase());
    setIsInvalid(false);
  };
  const paste = async () => {
    const text = await getStringAsync().catch(() => "");
    if (text) change(text);
  };
  const restore = async () => {
    if (!canRestore) return;
    setIsChecking(true);
    const outcome = await model.session.restore(key);
    setIsChecking(false);
    setIsInvalid(!outcome.ok);
  };

  return (
    <StartFrame
      header={<BackHeader onBack={goBack} />}
      footer={
        <Button
          label={t("start.restore.submit")}
          busy={isChecking}
          disabled={!canRestore && !isChecking}
          onPress={() => void restore()}
        />
      }
    >
      <Intro title={t("start.restore.title")}>{t("start.restore.body")}</Intro>
      <RecoveryKeyForm recoveryKey={key}>
        <Field
          label={t("start.restore.label")}
          placeholder={t("start.restore.placeholder")}
          value={key}
          onChange={change}
          invalid={isInvalid}
          secureTextEntry={!isVisible}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          // The only type that keeps most keyboards of Android from learning what is typed while it shows.
          keyboardType={Platform.OS === "android" && isVisible ? "visible-password" : "default"}
          autoComplete="current-password"
          enterKeyHint="go"
          onSubmitEditing={() => void restore()}
        />
      </RecoveryKeyForm>
      {isInvalid && <ErrorLine>{t("start.restore.errors.invalid")}</ErrorLine>}
      <View style={styles.buttons}>
        <Button
          small
          grow
          kind="quiet"
          label={t(isVisible ? "start.restore.hide" : "start.restore.show")}
          onPress={() => setIsVisible(!isVisible)}
        />
        <Button small grow kind="quiet" label={t("start.restore.paste")} onPress={() => void paste()} />
      </View>
      <InfoRow icon="hidden">{t("start.restore.helper")}</InfoRow>
      <InfoRow icon="phone">{t("start.restore.lostDevice")}</InfoRow>
    </StartFrame>
  );
}

const styles = StyleSheet.create({ buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 8 } });

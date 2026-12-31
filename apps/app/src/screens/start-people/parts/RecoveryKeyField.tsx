import { getStringAsync } from "expo-clipboard";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { ErrorLine } from "@/ui/Notes";
import { RecoveryKeyForm } from "../start/RecoveryKeyForm";

/** Where somebody types, pastes or lets a password manager fill in a recovery key. */
export function RecoveryKeyField({
  value,
  onChange,
  isInvalid,
  onSubmit,
}: {
  readonly value: string;
  readonly onChange: (key: string) => void;
  readonly isInvalid: boolean;
  readonly onSubmit: () => void;
}) {
  const { t } = useI18n();
  const [isVisible, setIsVisible] = useState(false);
  const change = (text: string) => onChange(text.replace(/\s/g, "").toLowerCase());
  const paste = async () => {
    const text = await getStringAsync().catch(() => "");
    if (text) change(text);
  };
  return (
    <>
      <RecoveryKeyForm recoveryKey={value}>
        <Field
          label={t("start.restore.label")}
          placeholder={t("start.restore.placeholder")}
          value={value}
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
          onSubmitEditing={onSubmit}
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
    </>
  );
}

const styles = StyleSheet.create({ buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 8 } });

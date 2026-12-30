import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Snack } from "@/ui/Messages";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";

export function ResetCircleScreen() {
  const { t } = useI18n();
  const goBack = useGoBack("/people");
  const [isAsking, setIsAsking] = useState(false);
  const [isDone, setIsDone] = useState(false);
  return (
    <View style={styles.grow}>
      <Screen
        header={<BackHeader title={t("people.resetCircle.action")} onBack={goBack} />}
        footer={<Button kind="quiet" danger label={t("people.resetCircle.action")} onPress={() => setIsAsking(true)} />}
      >
        <Text variant="large" style={styles.text}>
          {t("people.resetCircle.description")}
        </Text>
      </Screen>
      <ConfirmSheet
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title={t("people.resetCircle.confirm.title")}
        body={t("people.resetCircle.confirm.body")}
        confirm={t("people.resetCircle.confirm.confirm")}
        danger
        onConfirm={() => {
          model.people.resetCircle();
          setIsDone(true);
        }}
      />
      {isDone && <Snack text={t("people.resetCircle.doneToast")} onEnd={() => setIsDone(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({ grow: { flex: 1 }, text: { paddingHorizontal: 4, paddingTop: 4 } });

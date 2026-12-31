import { useRouter } from "expo-router";
import { Platform, StyleSheet } from "react-native";
import { useI18n } from "@/i18n";
import { model, useBackedUp, useRecoveryKey } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { useShare } from "../parts/share";
import { SaveToManager } from "./SaveToManager";

function SaveButtons({ recoveryKey }: { readonly recoveryKey: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const isBackedUp = useBackedUp();
  const { copied, copy } = useShare();
  const finish = () => {
    model.account.markBackedUp();
    router.dismissTo("/account");
  };
  return (
    <>
      {SaveToManager && <SaveToManager recoveryKey={recoveryKey} />}
      <Button
        kind={SaveToManager ? "quiet" : "main"}
        {...(copied && { icon: "check" })}
        label={t(copied ? "common.actions.copied" : "common.actions.copy")}
        onPress={() => void copy(recoveryKey)}
      />
      {!isBackedUp && <Button kind="text" label={t("account.recovery.savedConfirm")} onPress={finish} />}
    </>
  );
}

export function RecoveryKeyScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  const recoveryKey = useRecoveryKey();
  return (
    <Screen
      header={<BackHeader title={t("account.recovery.title")} onBack={goBack} />}
      footer={recoveryKey && <SaveButtons recoveryKey={recoveryKey} />}
    >
      <Intro level={2} title={t("account.recovery.introTitle")}>{t("account.recovery.introBody")}</Intro>
      {recoveryKey && (
        <Tile style={styles.tile}>
          <Text selectable variant="detailTitle" style={styles.key}>
            {recoveryKey}
          </Text>
        </Tile>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: "center", paddingVertical: 20, paddingHorizontal: 14, marginBottom: 4 },
  key: {
    ...Platform.select({
      ios: { fontFamily: "Menlo" },
      android: { fontFamily: "monospace" },
      // Two lines of the same length.
      web: { fontFamily: "ui-monospace, Menlo, Consolas, monospace", maxWidth: "19ch", wordBreak: "break-all" } as object,
    }),
  },
});

import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, useBackedUp, useRecoveryKey } from "@/model";
import { useDetailBack, useGoBack } from "@/shell/navigation";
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
  const goBack = useGoBack("/account");
  const isBackedUp = useBackedUp();
  const { copied, copy } = useShare();
  const finish = () => {
    model.account.markBackedUp();
    goBack();
  };
  return (
    <>
      {SaveToManager && <SaveToManager recoveryKey={recoveryKey} />}
      <Button
        kind={SaveToManager ? "quiet" : "main"}
        {...(copied && { icon: "check" })}
        label={t(copied ? "common.actions.copied" : "common.actions.copy")}
        onPress={() => void copy(recoveryKey, { isSensitive: true })}
      />
      {!isBackedUp && <Button kind="text" label={t("account.recovery.savedConfirm")} onPress={finish} />}
    </>
  );
}

/** Android covers the bottom of the screen for a while after something was copied. */
const COPY_COVERS_FOOTER = Platform.OS === "android";

export function RecoveryKeyScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  const recoveryKey = useRecoveryKey();
  const buttons = recoveryKey && <SaveButtons recoveryKey={recoveryKey} />;
  return (
    <Screen
      header={<BackHeader title={t("account.recovery.title")} onBack={goBack} />}
      footer={!COPY_COVERS_FOOTER && buttons}
    >
      <Intro level={2} title={t("account.recovery.introTitle")}>{t("account.recovery.introBody")}</Intro>
      {recoveryKey && (
        <Tile style={styles.tile}>
          <Text selectable variant="detailTitle" style={styles.key}>
            {recoveryKey}
          </Text>
        </Tile>
      )}
      {COPY_COVERS_FOOTER && <View style={styles.buttons}>{buttons}</View>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  buttons: { paddingTop: 14, gap: 4 },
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

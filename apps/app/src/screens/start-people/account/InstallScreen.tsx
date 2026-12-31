import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { useBackedUp } from "@/model";
import { hasOwnStorage, type InstallWay, useInstallWay } from "@/shell/install";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Icon } from "@/ui/Icon";
import { InfoRow, Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { usesMouse } from "@/ui/usesMouse";

const titles = {
  prompt: usesMouse ? "account.install.computer" : "account.install.homeScreen",
  share: "account.install.homeScreen",
  dock: "account.install.dock",
  menu: "account.install.homeScreen",
} as const satisfies Record<InstallWay, string>;

export const useInstallTitle = (way: InstallWay) => useI18n().t(titles[way]);

function Step({ number, isDone, children }: { readonly number: number; readonly isDone?: boolean; readonly children: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.number}>{isDone ? <Icon name="check" size={20} colour="ok" /> : <Text strong>{number}.</Text>}</View>
      <Text style={styles.grow}>{children}</Text>
    </View>
  );
}

/** For browsers that do not ask by themselves. */
export function InstallScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useDetailBack("/account");
  const isBackedUp = useBackedUp();
  const way = useInstallWay() ?? "menu";
  const title = useInstallTitle(way);
  const steps = {
    prompt: [],
    share: [t("account.install.share"), t("account.install.addToHomeScreen")],
    dock: [t("account.install.addToDock")],
    menu: [t("account.install.menu")],
  }[way];
  return (
    <Screen
      header={<BackHeader title={title} onBack={goBack} />}
      footer={
        hasOwnStorage && !isBackedUp ? (
          <Button label={t("account.recovery.introTitle")} onPress={() => router.push("/account/recovery-key")} />
        ) : undefined
      }
    >
      <Intro level={2} title={t("account.install.introTitle")}>
        {t(hasOwnStorage ? "account.install.ownStorage" : "account.install.sameStorage")}
      </Intro>
      <Tile style={styles.steps}>
        {hasOwnStorage && (
          <Step number={1} isDone={isBackedUp}>
            {t("account.install.saveKey")}
          </Step>
        )}
        {steps.map((step, index) => (
          <Step key={step} number={index + (hasOwnStorage ? 2 : 1)}>
            {step}
          </Step>
        ))}
        {hasOwnStorage && <Step number={steps.length + 2}>{t("account.install.restore")}</Step>}
      </Tile>
      {hasOwnStorage && <InfoRow icon="time">{t("account.install.why")}</InfoRow>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  steps: { padding: 16, gap: 14 },
  step: { flexDirection: "row", gap: 10 },
  number: { width: 22, alignItems: "center" },
  grow: { flex: 1, minWidth: 0 },
});

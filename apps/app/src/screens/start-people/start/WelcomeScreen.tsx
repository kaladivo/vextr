import { useRouter } from "expo-router";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { hasOwnStorage, isInstalled } from "@/shell/install";
import { Stall } from "@/ui/art/Scene";
import { Button } from "@/ui/Button";
import { Logo } from "@/ui/Logo";
import { InfoRow } from "@/ui/Notes";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { StartFrame } from "./StartFrame";

/** Both halves of the headline fit on one line each. */
const headlineIn = (width: number) => (width >= 1200 ? "poster" : width >= 360 ? "heading" : "page");

export function WelcomeScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  const { width } = useWindowDimensions();
  return (
    <StartFrame
      footer={
        <View style={[styles.buttons, isWide && styles.beside]}>
          <Button label={t("start.welcome.getStarted")} onPress={model.session.lookAround} />
          <Button kind="text" label={t("start.welcome.haveAccount")} onPress={() => router.push("/restore")} />
        </View>
      }
    >
      {!isWide && <Stall scene="welcome" />}
      <View style={styles.text}>
        <Logo size={24} />
        <Text variant={headlineIn(width)} style={styles.headline}>
          {t("start.welcome.headline")}
        </Text>
        <Text variant="large" colour="ink2" style={styles.promise}>
          {t("start.welcome.promise")}
        </Text>
        {isInstalled && hasOwnStorage && <InfoRow icon="key">{t("account.install.startsEmpty")}</InfoRow>}
      </View>
    </StartFrame>
  );
}

const styles = StyleSheet.create({
  text: { paddingTop: 22, paddingHorizontal: 6, alignItems: "flex-start" },
  headline: { marginTop: 14 },
  promise: { marginTop: 8 },
  buttons: { gap: 8 },
  beside: { width: 332, maxWidth: "100%", paddingLeft: 6, paddingTop: 12 },
});

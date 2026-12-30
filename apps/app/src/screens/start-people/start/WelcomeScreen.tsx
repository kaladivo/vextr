import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { Stall } from "@/ui/art/Scene";
import { Button } from "@/ui/Button";
import { Logo } from "@/ui/Logo";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { StartFrame } from "./StartFrame";

export function WelcomeScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  return (
    <StartFrame
      footer={
        <>
          <Button label={t("start.welcome.lookAround")} onPress={model.session.lookAround} />
          <Button kind="text" label={t("start.welcome.haveAccount")} onPress={() => router.push("/restore")} />
        </>
      }
    >
      {!isWide && <Stall scene="welcome" />}
      <View style={styles.text}>
        <Logo size={24} />
        <Text variant="display" style={styles.headline}>
          {t("start.welcome.headline")}
        </Text>
        <Text variant="large" colour="ink2" style={styles.promise}>
          {t("start.welcome.promise")}
        </Text>
      </View>
    </StartFrame>
  );
}

const styles = StyleSheet.create({
  text: { paddingTop: 22, paddingHorizontal: 6, alignItems: "flex-start" },
  headline: { marginTop: 14 },
  promise: { marginTop: 8 },
});

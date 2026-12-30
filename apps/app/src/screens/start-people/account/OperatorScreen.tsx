import { StyleSheet } from "react-native";
import { useI18n } from "@/i18n";
import { useGoBack } from "@/shell/navigation";
import { BackHeader } from "@/ui/Header";
import { Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";

export function OperatorScreen() {
  const { t } = useI18n();
  const goBack = useGoBack("/account/network");
  return (
    <Screen header={<BackHeader onBack={goBack} />}>
      <Intro title={t("account.network.operatorSees")}>
        {t("account.network.directoriesInfo.singleOperatorTruth")}
      </Intro>
      <Text variant="large" colour="ink2" style={styles.more}>
        {t("account.network.directoriesInfo.singleOperatorAuthor")}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ more: { paddingHorizontal: 4 } });

import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Blocked, model } from "@/model";
import { Button } from "@/ui/Button";
import { Logo } from "@/ui/Logo";
import { Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { update } from "./update";

const isWeb = Platform.OS === "web";

/** Instead of the whole app when no screen can work. */
export function BlockedScreen({ reason }: { readonly reason: Blocked }) {
  const { t } = useI18n();
  const { title, body, action } = {
    "other tab": {
      title: t("everywhere.anotherTab.title"),
      body: t("everywhere.anotherTab.body"),
      action: <Button label={t("everywhere.anotherTab.action")} onPress={model.app.takeOver} />,
    },
    "app too old": {
      title: t("everywhere.appTooOld.title"),
      body: t("everywhere.appTooOld.body"),
      action: update && <Button label={t("everywhere.appTooOld.action")} onPress={update} />,
    },
    "storage failed": {
      title: t("everywhere.storageFailed.title"),
      body: t(isWeb ? "everywhere.storageFailed.webBody" : "everywhere.storageFailed.body"),
      action: (
        <Button
          label={t(isWeb ? "everywhere.storageFailed.webAction" : "everywhere.storageFailed.action")}
          onPress={model.app.restart}
        />
      ),
    },
  }[reason];
  return (
    <Screen footer={action}>
      <View style={styles.logo}>
        <Logo size={32} />
      </View>
      <Intro title={title}>{body}</Intro>
    </Screen>
  );
}

const styles = StyleSheet.create({ logo: { paddingTop: 40, paddingBottom: 24 } });

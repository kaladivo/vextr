import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, useAbout } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { openShortcuts } from "@/shell/shortcutList";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, Note } from "@/ui/Notes";
import { SettingsRow } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { useShare } from "../parts/share";
import { Article } from "./Article";

const topics = ["circles", "offers", "reveal", "recovery"] as const;

function Diagnostics() {
  const { t } = useI18n();
  const { copied, share } = useShare();
  const [result, setResult] = useState<"shared" | "failed" | null>(null);
  const create = async () => {
    const outcome = await model.account.exportDiagnostics();
    setResult(outcome.ok ? "shared" : "failed");
    if (outcome.ok) await share(outcome.value);
  };
  return (
    <Tile style={styles.diagnostics}>
      <Text variant="offerTitle">{t("account.about.diagnosticsTitle")}</Text>
      <Text variant="meta" colour="ink2">
        {t("account.about.diagnosticsHelper")}
      </Text>
      <View style={styles.export}>
        <Button
          small
          kind="raised"
          {...(copied && { icon: "check" })}
          label={t(copied ? "common.actions.copied" : "account.about.diagnosticsButton")}
          onPress={() => void create()}
        />
        {result === "shared" && (
          <Text variant="meta" strong colour="ok" role="status" style={styles.shrink}>
            {t("account.about.diagnosticsSuccess")}
          </Text>
        )}
      </View>
      {result === "failed" && <ErrorLine>{t("account.about.diagnosticsError")}</ErrorLine>}
    </Tile>
  );
}

export function HelpScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  const { version } = useAbout();
  const { hasRail } = useRoom();
  const hasKeyboard = Platform.OS === "web" && hasRail;
  return (
    <Screen header={<BackHeader title={t("account.about.helpTitle")} onBack={goBack} />}>
      {topics.map((topic) => (
        <Article
          key={topic}
          title={t(`account.about.helpItems.${topic}.title`)}
          paragraphs={[t(`account.about.helpItems.${topic}.body`)]}
        />
      ))}
      {hasKeyboard && (
        <View style={styles.shortcuts}>
          <SettingsRow icon="help" label={t("everywhere.shortcuts.title")} onPress={openShortcuts} />
        </View>
      )}
      <Diagnostics />
      <Note>{t("account.about.version", { version })}</Note>
    </Screen>
  );
}

const styles = StyleSheet.create({
  shortcuts: { paddingBottom: 12 },
  diagnostics: { padding: 14, gap: 4 },
  export: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, paddingTop: 8 },
  shrink: { flexShrink: 1 },
});

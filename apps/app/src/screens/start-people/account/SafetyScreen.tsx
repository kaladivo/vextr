import { useI18n } from "@/i18n";
import { CONTACT } from "@/screens/shared/Contact";
import { useDetailBack } from "@/shell/navigation";
import { BackHeader } from "@/ui/Header";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Rules } from "../parts/Rules";
import { Article } from "./Article";

export function SafetyScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  return (
    <Screen header={<BackHeader title={t("account.safety.title")} onBack={goBack} />}>
      <Text variant="large" style={{ paddingHorizontal: 4, paddingBottom: 12 }}>
        {t("start.rules.intro")}
      </Text>
      <Rules />
      <Article title={t("account.safety.reportsTitle")} paragraphs={[t("account.safety.reportsBody")]} />
      <Article
        title={t("account.safety.childrenTitle")}
        paragraphs={[t("account.safety.childrenBody", { email: CONTACT })]}
      />
    </Screen>
  );
}

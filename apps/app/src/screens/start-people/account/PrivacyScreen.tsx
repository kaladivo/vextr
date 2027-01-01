import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { isGoogleOrApple, useWaking } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { InfoRow } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { usePrivacyPolicy } from "../parts/privacyPolicy";
import { Article } from "./Article";

export function PrivacyScreen() {
  const { t } = useI18n();
  const goBack = useDetailBack("/account");
  const openPolicy = usePrivacyPolicy();
  const company = useWaking()?.distributors.find(isGoogleOrApple);
  const words = "account.about.privacyParties";
  return (
    <Screen header={<BackHeader title={t("account.about.privacyTitle")} onBack={goBack} />}>
      <Text variant="large" style={styles.intro}>
        {t("account.about.privacyIntro")}
      </Text>
      <View style={styles.early}>
        <InfoRow icon="alert">{t("account.about.privacyEarly")}</InfoRow>
      </View>
      <Article
        title={t(`${words}.otherUsers.title`)}
        paragraphs={[t(`${words}.otherUsers.body`), t(`${words}.otherUsers.extra`)]}
      />
      <Article title={t(`${words}.smsProvider.title`)} paragraphs={[t(`${words}.smsProvider.body`)]} />
      <Article title={t(`${words}.verifier.title`)} paragraphs={[t(`${words}.verifier.body`)]} />
      <Article
        title={t(`${words}.directories.title`)}
        paragraphs={[t(`${words}.directories.body`), t(`${words}.directories.extra`)]}
      />
      <Article title={t(`${words}.relays.title`)} paragraphs={[t(`${words}.relays.body`)]} />
      <Article title={t(`${words}.photoServers.title`)} paragraphs={[t(`${words}.photoServers.body`)]} />
      <Article
        title={t(`${words}.push.title`)}
        paragraphs={[t(`${words}.push.body`), ...(company ? [t(`${words}.push.extra`, { name: company.name })] : [])]}
      />
      <Article title={t(`${words}.sync.title`)} paragraphs={[t(`${words}.sync.body`)]} />
      <Button kind="quiet" label={t("start.rules.privacyLink")} onPress={openPolicy} />
    </Screen>
  );
}

const styles = StyleSheet.create({ intro: { paddingHorizontal: 4 }, early: { paddingBottom: 18 } });

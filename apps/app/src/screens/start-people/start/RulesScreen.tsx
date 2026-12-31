import { Linking } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { Button } from "@/ui/Button";
import { Intro } from "@/ui/Notes";
import { Rules } from "../parts/Rules";
import { StartFrame } from "./StartFrame";

/** The app has this page only behind the rules, so it is the one of the website. */
const privacyPages = {
  en: "https://vextr.app/privacy",
  cs: "https://vextr.app/cs/soukromi",
  sk: "https://vextr.app/sk/sukromie",
} as const;

/** Once for every account, before anything else. */
export function RulesScreen() {
  const { t, language } = useI18n();
  return (
    <StartFrame
      footer={
        <>
          <Button label={t("start.rules.agree")} onPress={model.session.agreeToRules} />
          <Button
            kind="text"
            label={t("start.rules.privacyLink")}
            onPress={() => void Linking.openURL(privacyPages[language])}
          />
        </>
      }
    >
      <Intro title={t("start.rules.title")}>{t("start.rules.intro")}</Intro>
      <Rules />
    </StartFrame>
  );
}

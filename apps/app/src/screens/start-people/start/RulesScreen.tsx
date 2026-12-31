import { useI18n } from "@/i18n";
import { model } from "@/model";
import { Button } from "@/ui/Button";
import { Intro } from "@/ui/Notes";
import { usePrivacyPolicy } from "../parts/privacyPolicy";
import { Rules } from "../parts/Rules";
import { StartFrame } from "./StartFrame";

/** Once for every account, before anything else. */
export function RulesScreen() {
  const { t } = useI18n();
  const openPolicy = usePrivacyPolicy();
  return (
    <StartFrame
      footer={
        <>
          <Button label={t("start.rules.agree")} onPress={model.session.agreeToRules} />
          <Button kind="text" label={t("start.rules.privacyLink")} onPress={openPolicy} />
        </>
      }
    >
      <Intro title={t("start.rules.title")}>{t("start.rules.intro")}</Intro>
      <Rules />
    </StartFrame>
  );
}

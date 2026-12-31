import { recoveryKeyToRoot } from "@vextr/core";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import type { EraseProblem } from "@/model/session";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { CONTACT } from "@/screens/shared/Contact";
import { Button } from "@/ui/Button";
import { Logo } from "@/ui/Logo";
import { ErrorLine, InfoRow, Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { RecoveryKeyField } from "../parts/RecoveryKeyField";

const PROBLEMS = {
  unreachable: "account.eraseAccount.unreachable",
  "nothing found": "account.eraseAccount.nothingFound",
  incomplete: "account.eraseAccount.incomplete",
} as const;

/** Deletes any account by its recovery key, for people who do not have the app any more. No page leads here. */
export function EraseAccountScreen() {
  const { t } = useI18n();
  const [key, setKey] = useState("");
  const [problem, setProblem] = useState<EraseProblem | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [isDone, setIsDone] = useState(false);

  const change = (text: string) => {
    if (isErasing) return;
    setKey(text);
    setProblem(null);
  };
  const ask = () => {
    if (key === "" || isErasing) return;
    if (recoveryKeyToRoot(key)) setIsAsking(true);
    else setProblem("invalid");
  };
  const erase = async () => {
    setProblem(null);
    setIsErasing(true);
    const outcome = await model.session.erase(key);
    setIsErasing(false);
    if (!outcome.ok) return setProblem(outcome.reason);
    setKey("");
    setIsDone(true);
  };

  const logo = (
    <View style={styles.logo}>
      <Logo size={32} />
    </View>
  );
  const limits = <InfoRow icon="server">{t("account.eraseAccount.limits")}</InfoRow>;

  if (isDone)
    return (
      <Screen>
        {logo}
        <View accessibilityLiveRegion="polite">
          <Intro title={t("account.eraseAccount.doneTitle")}>{t("account.eraseAccount.doneBody")}</Intro>
        </View>
        {limits}
      </Screen>
    );
  return (
    <Screen
      footer={
        <Button
          kind="quiet"
          danger
          label={t("account.deleteAccount.confirmButton")}
          busy={isErasing}
          disabled={key === "" && !isErasing}
          onPress={ask}
        />
      }
    >
      {logo}
      <Intro title={t("account.deleteAccount.action")}>{t("account.eraseAccount.body")}</Intro>
      <RecoveryKeyField value={key} onChange={change} isInvalid={problem === "invalid"} onSubmit={ask} />
      {problem !== null && problem !== "invalid" && <ErrorLine>{t(PROBLEMS[problem])}</ErrorLine>}
      {limits}
      <InfoRow icon="key">{t("account.eraseAccount.lostKey", { email: CONTACT })}</InfoRow>
      <ConfirmSheet
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title={t("account.deleteAccount.confirmTitle")}
        body={t("account.eraseAccount.confirmBody")}
        confirm={t("account.deleteAccount.confirmButton")}
        danger
        onConfirm={() => void erase()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ logo: { paddingTop: 40, paddingBottom: 24 } });

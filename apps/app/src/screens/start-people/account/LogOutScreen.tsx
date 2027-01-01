import { useRouter } from "expo-router";
import { useState } from "react";
import { useI18n } from "@/i18n";
import { model, useBackedUp } from "@/model";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, InfoRow, Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";

/** Logging out goes back to Welcome by itself, because the session ends. */
export function LogOutScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useDetailBack("/account");
  const isBackedUp = useBackedUp();
  const [isAsking, setIsAsking] = useState(false);
  const [leaving, setLeaving] = useState<"now" | "anyway" | null>(null);
  const [isNotSynced, setIsNotSynced] = useState(false);
  const logOut = async (how: "now" | "anyway") => {
    setLeaving(how);
    const outcome = await model.account.logOut({ anyway: how === "anyway" });
    setLeaving(null);
    setIsNotSynced(!outcome.ok);
  };
  return (
    <Screen
      header={<BackHeader title={t("account.logOut.action")} onBack={goBack} />}
      footer={
        isBackedUp ? (
          <>
            <Button
              label={t(isNotSynced ? "common.actions.retry" : "account.logOut.action")}
              busy={leaving === "now"}
              disabled={leaving === "anyway"}
              onPress={() => (isNotSynced ? void logOut("now") : setIsAsking(true))}
            />
            {isNotSynced && (
              <Button
                kind="quiet"
                danger
                label={t("account.logOut.anyway")}
                busy={leaving === "anyway"}
                disabled={leaving === "now"}
                onPress={() => void logOut("anyway")}
              />
            )}
          </>
        ) : (
          <Button label={t("account.logOut.saveKey")} onPress={() => router.push("/account/recovery-key")} />
        )
      }
    >
      <Intro title={t("account.logOut.title")}>{t("account.logOut.body")}</Intro>
      {!isBackedUp && (
        <InfoRow icon="key" colour="warn">
          {t("account.logOut.keyNotSaved")}
        </InfoRow>
      )}
      <InfoRow icon="time">{t("account.logOut.offers")}</InfoRow>
      <InfoRow icon="edit">{t("account.logOut.drafts")}</InfoRow>
      {isNotSynced && <ErrorLine>{t("account.logOut.notSynced")}</ErrorLine>}
      <ConfirmSheet
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title={t("account.logOut.confirmTitle")}
        body={t("account.logOut.confirmBody")}
        confirm={t("account.logOut.action")}
        onConfirm={() => void logOut("now")}
      />
    </Screen>
  );
}

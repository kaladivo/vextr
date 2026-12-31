import { useState } from "react";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { InfoRow, Intro } from "@/ui/Notes";
import { RecoveryKeyField } from "../parts/RecoveryKeyField";
import { StartFrame } from "./StartFrame";

export function RestoreScreen() {
  const { t } = useI18n();
  const goBack = useGoBack("/welcome");
  const [key, setKey] = useState("");
  const [isInvalid, setIsInvalid] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  const canRestore = key !== "" && !isInvalid && !isChecking;

  const change = (text: string) => {
    setKey(text);
    setIsInvalid(false);
  };
  const restore = async () => {
    if (!canRestore) return;
    setIsChecking(true);
    const outcome = await model.session.restore(key);
    setIsChecking(false);
    setIsInvalid(!outcome.ok);
  };

  return (
    <StartFrame
      header={<BackHeader onBack={goBack} />}
      footer={
        <Button
          label={t("start.restore.submit")}
          busy={isChecking}
          disabled={!canRestore && !isChecking}
          onPress={() => void restore()}
        />
      }
    >
      <Intro title={t("start.restore.title")}>{t("start.restore.body")}</Intro>
      <RecoveryKeyField value={key} onChange={change} isInvalid={isInvalid} onSubmit={() => void restore()} />
      <InfoRow icon="hidden">{t("start.restore.helper")}</InfoRow>
      <InfoRow icon="phone">{t("start.restore.lostDevice")}</InfoRow>
    </StartFrame>
  );
}

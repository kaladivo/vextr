import { useState } from "react";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import type { PhraseFailure } from "@/model/session";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, InfoRow, Intro } from "@/ui/Notes";
import { PhraseField } from "./PhraseField";
import { StartFrame } from "./StartFrame";

const useFailureWords = () => {
  const { t } = useI18n();
  return (failure: PhraseFailure) => {
    switch (failure.reason) {
      case "wrong count":
        return t("start.restore.errors.wrongCount", { count: failure.count });
      case "unknown word":
        return t("start.restore.errors.wordNotInList", { word: failure.word });
      case "wrong words":
        return t("start.restore.errors.wrongWords");
    }
  };
};

export function RestoreScreen() {
  const { t } = useI18n();
  const goBack = useGoBack("/welcome");
  const failureWords = useFailureWords();
  const [phrase, setPhrase] = useState("");
  const [failure, setFailure] = useState<PhraseFailure | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  const canRestore = phrase.trim() !== "" && failure === null && !isChecking;

  const restore = async () => {
    if (!canRestore) return;
    setIsChecking(true);
    const outcome = await model.session.restore(phrase);
    setIsChecking(false);
    setFailure(outcome.ok ? null : outcome);
  };

  return (
    <StartFrame
      header={<BackHeader onBack={goBack} />}
      footer={
        <Button
          label={t("start.restore.submit")}
          busy={isChecking}
          disabled={!canRestore && !isChecking}
          onPress={restore}
        />
      }
    >
      <Intro title={t("start.restore.title")}>{t("start.restore.body")}</Intro>
      <PhraseField
        value={phrase}
        invalid={failure !== null}
        unknownWord={failure?.reason === "unknown word" ? failure.word : null}
        onChange={(text) => {
          setPhrase(text);
          setFailure(null);
        }}
        onSubmit={() => void restore()}
      />
      {failure && <ErrorLine>{failureWords(failure)}</ErrorLine>}
      <InfoRow icon="hidden">{t("start.restore.helper")}</InfoRow>
      <InfoRow icon="phone">{t("start.restore.lostDevice")}</InfoRow>
    </StartFrame>
  );
}

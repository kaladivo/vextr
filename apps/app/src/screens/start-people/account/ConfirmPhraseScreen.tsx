import { useRouter } from "expo-router";
import { createRef, useState } from "react";
import type { TextInputInstance } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { ErrorLine, Intro } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { useNoScreenshots } from "../parts/noScreenshots";
import { secretInput } from "../parts/secretInput";

export function ConfirmPhraseScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useGoBack("/account/phrase");
  useNoScreenshots("confirm phrase");
  const [positions] = useState(model.account.pickWordsToCheck);
  const [typed, setTyped] = useState<Readonly<Record<number, string>>>({});
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const [isChecking, setIsChecking] = useState(false);
  const [fields] = useState(() => positions.map(() => createRef<TextInputInstance>()));
  const isComplete = positions.every((position) => typed[position]?.trim());

  const check = async () => {
    setIsChecking(true);
    const outcome = await model.account.checkWords(
      positions.map((position) => ({ position, word: typed[position] ?? "" })),
    );
    setIsChecking(false);
    if (outcome.ok) return router.dismissTo("/account");
    setWrong(outcome.positions);
    fields[positions.findIndex((position) => outcome.positions.includes(position))]?.current?.focus();
  };
  const submit = (index: number) => {
    const next = fields[index + 1];
    if (next) next.current?.focus();
    else if (isComplete) void check();
  };

  return (
    <Screen
      header={<BackHeader title={t("account.recovery.title")} onBack={goBack} />}
      footer={
        <Button
          label={t("account.recovery.confirmButton")}
          disabled={!isComplete}
          busy={isChecking}
          onPress={() => void check()}
        />
      }
    >
      <Intro level={2} title={t("account.recovery.confirmTitle")}>{t("account.recovery.confirmBody")}</Intro>
      <Joined>
        {positions.map((position, index) => (
          <Field
            key={position}
            {...(fields[index] && { ref: fields[index] })}
            label={t("account.recovery.wordPrompt", { number: String(position) })}
            value={typed[position] ?? ""}
            onChange={(word) => {
              setTyped({ ...typed, [position]: word });
              setWrong(wrong.filter((other) => other !== position));
            }}
            invalid={wrong.includes(position)}
            autoFocus={index === 0}
            {...secretInput}
            enterKeyHint={index < positions.length - 1 ? "next" : "done"}
            submitBehavior="submit"
            onSubmitEditing={() => submit(index)}
          />
        ))}
      </Joined>
      {wrong.length > 0 && <ErrorLine>{t("account.recovery.mismatchError")}</ErrorLine>}
    </Screen>
  );
}

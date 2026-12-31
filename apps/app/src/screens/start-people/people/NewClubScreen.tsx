import { useRouter } from "expo-router";
import { useState } from "react";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, InfoRow } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";

const problems = {
  "no name": "people.clubs.create.nameError",
  "name too long": "everywhere.errors.tooLong",
} as const;

export function NewClubScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useGoBack("/people");
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<keyof typeof problems | null>(null);

  const create = async () => {
    const outcome = model.clubs.create(name);
    await model.app.saved();
    if (outcome.ok) router.replace({ pathname: "/club/[id]", params: { id: outcome.value } });
    else setProblem(outcome.reason);
  };

  return (
    <Screen
      header={<BackHeader title={t("people.clubs.create.title")} onBack={goBack} />}
      footer={<Button label={t("people.clubs.create.submit")} onPress={() => void create()} />}
    >
      <Field
        label={t("people.clubs.create.nameLabel")}
        placeholder={t("people.clubs.create.namePlaceholder")}
        value={name}
        onChange={(text) => {
          setName(text);
          setProblem(null);
        }}
        invalid={problem !== null}
        autoComplete="off"
        enterKeyHint="done"
        onSubmitEditing={create}
      />
      {problem && <ErrorLine>{t(problems[problem])}</ErrorLine>}
      <InfoRow icon="alert">{t("people.clubs.create.linkNote")}</InfoRow>
    </Screen>
  );
}

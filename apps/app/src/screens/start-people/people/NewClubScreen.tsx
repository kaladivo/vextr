import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, type PickedPhoto } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { Icon } from "@/ui/Icon";
import { ErrorLine, InfoRow } from "@/ui/Notes";
import { ClubPicture } from "@/ui/Photo";
import { Screen } from "@/ui/Screen";
import { useColours } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { chooseSquare } from "@/screens/shared/photos/pickPhotos";
import { usePhotoProblemWords } from "../parts/usePhotoProblemWords";

type Failure = Extract<Awaited<ReturnType<typeof model.clubs.create>>, { ok: false }>["reason"];

const useFailureWords = () => {
  const { t } = useI18n();
  const photoProblem = usePhotoProblemWords();
  return (failure: Failure) => {
    switch (failure) {
      case "no name":
        return t("people.clubs.create.nameError");
      case "name too long":
        return t("everywhere.errors.tooLong");
      case "offline":
        return t("everywhere.errors.network");
      default:
        return photoProblem(failure);
    }
  };
};

function Picture({ name, picture }: { readonly name: string; readonly picture: PickedPhoto | null }) {
  const colours = useColours();
  if (picture || name.trim() !== "")
    return <ClubPicture name={name} source={picture && { uri: picture.uri }} size={72} />;
  return (
    <View style={[styles.noPicture, { backgroundColor: colours.raised }]}>
      <Icon name="camera" colour="ink2" />
    </View>
  );
}

export function NewClubScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useGoBack("/people");
  const failureWords = useFailureWords();
  const [name, setName] = useState("");
  const [picture, setPicture] = useState<PickedPhoto | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const isNameWrong = failure === "no name" || failure === "name too long";

  const choosePicture = async () => {
    const picked = await chooseSquare();
    if (!picked) return;
    setPicture(picked);
    setFailure(null);
  };
  const create = async () => {
    setIsCreating(true);
    const outcome = await model.clubs.create({ name, picture });
    setIsCreating(false);
    if (outcome.ok) router.replace({ pathname: "/club/[id]", params: { id: outcome.value } });
    else setFailure(outcome.reason);
  };

  return (
    <Screen
      header={<BackHeader title={t("people.clubs.create.title")} onBack={goBack} />}
      footer={<Button label={t("people.clubs.create.submit")} busy={isCreating} onPress={() => void create()} />}
    >
      <Tile style={styles.picture}>
        <Picture name={name} picture={picture} />
        <View style={styles.pictureButtons}>
          <Button
            small
            kind="raised"
            label={t("people.clubs.create.choosePicture")}
            onPress={() => void choosePicture()}
          />
          {picture && (
            <Button small kind="text" label={t("common.a11y.removePhoto")} onPress={() => setPicture(null)} />
          )}
        </View>
      </Tile>
      <Field
        label={t("people.clubs.create.nameLabel")}
        placeholder={t("people.clubs.create.namePlaceholder")}
        value={name}
        onChange={(text) => {
          setName(text);
          setFailure(null);
        }}
        invalid={isNameWrong}
        autoComplete="off"
        enterKeyHint="done"
        onSubmitEditing={() => void create()}
      />
      {failure && <ErrorLine>{failureWords(failure)}</ErrorLine>}
      <InfoRow icon="alert">{t("people.clubs.create.linkNote")}</InfoRow>
    </Screen>
  );
}

const styles = StyleSheet.create({
  picture: { flexDirection: "row", alignItems: "center", gap: 16, padding: 14, marginBottom: 10 },
  pictureButtons: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  noPicture: { width: 72, height: 72, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});

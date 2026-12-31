import { useRouter } from "expo-router";
import { useEffect, useEffectEvent, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Me, model, type MyPhone, type PhotoProblem, useMe } from "@/model";
import { MyPicture } from "@/shell/MyPicture";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { Icon } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { type Anchor, Menu, useAnchor } from "@/ui/Menu";
import { ErrorLine, InfoRow, SectionHeading } from "@/ui/Notes";
import { Row, RowText, SettingsRow } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { Spread } from "../parts/Spread";
import { nameInput } from "../parts/nameInput";
import { shortNpub } from "../parts/shorten";
import { chooseSquare } from "@/screens/shared/photos/pickPhotos";
import { usePhotoProblemWords } from "../parts/usePhotoProblemWords";
import { viaKeys } from "./nostrWords";
import { PhoneStatus } from "./PhoneStatus";

/** Each saved name goes to the other devices, so not every letter does. */
const SAVE_AFTER = 500;
const ADD_PHONE = "/bring/phone?from=account";

function MyPhoto({ hasPhoto }: { readonly hasPhoto: boolean }) {
  const { t } = useI18n();
  const problemWords = usePhotoProblemWords();
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<PhotoProblem | null>(null);
  const change = async () => {
    const picked = await chooseSquare();
    if (!picked) return;
    setIsSaving(true);
    const outcome = await model.account.setPhoto(picked);
    setIsSaving(false);
    setProblem(outcome.ok ? null : outcome.reason);
  };
  return (
    <Tile style={styles.photo}>
      <MyPicture size={72} />
      <View style={styles.photoButtons}>
        <Button
          small
          kind="raised"
          busy={isSaving}
          label={t(hasPhoto ? "account.me.changePhoto" : "common.a11y.addPhoto")}
          onPress={() => void change()}
        />
        {hasPhoto && (
          <Button
            small
            kind="text"
            label={t("account.me.removePhoto")}
            onPress={() => void model.account.setPhoto(null)}
          />
        )}
      </View>
      {problem && (
        <View style={styles.problem}>
          <ErrorLine>{problemWords(problem)}</ErrorLine>
        </View>
      )}
    </Tile>
  );
}

function MyName({ name }: { readonly name: string }) {
  const { t } = useI18n();
  const [typed, setTyped] = useState(name);
  const [isTooLong, setIsTooLong] = useState(false);
  const save = (text = typed) => {
    if (text.trim() !== name) setIsTooLong(!model.account.setName(text).ok);
  };
  const saveNow = useEffectEvent(save);
  useEffect(() => {
    const timer = setTimeout(() => saveNow(typed), SAVE_AFTER);
    return () => clearTimeout(timer);
  }, [typed]);
  // A page that closes takes the field away without a blur.
  useEffect(() => () => saveNow(), []);
  return (
    <View>
      <Field
        label={t("account.me.nameLabel")}
        placeholder={t("account.me.namePlaceholder")}
        value={typed}
        onChange={(text) => {
          setTyped(text);
          setIsTooLong(false);
        }}
        invalid={isTooLong}
        {...nameInput}
        autoComplete="name"
        enterKeyHint="done"
        onBlur={() => save()}
        onSubmitEditing={() => save()}
        trailing={<Icon name="edit" size={18} colour="ink2" />}
      />
      {isTooLong && <ErrorLine>{t("everywhere.errors.tooLong")}</ErrorLine>}
    </View>
  );
}

function PhoneRow({ phone, isOnly }: { readonly phone: MyPhone; readonly isOnly: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const { ref, measure } = useAnchor();
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const { id, number, verified, isMain } = phone;
  return (
    <View ref={ref}>
      <Row onPress={() => measure(setAnchor)} trailing={<Icon name="more" size={18} colour="ink2" />}>
        <Spread>
          <View>
            <RowText title={number} note={isMain && !isOnly ? t("account.me.mainPhone") : undefined} />
          </View>
          <PhoneStatus verified={verified} />
        </Spread>
      </Row>
      <Menu
        title={number}
        open={anchor !== null}
        anchor={anchor}
        onClose={() => setAnchor(null)}
        items={[
          ...(isMain
            ? []
            : [
                {
                  icon: "check",
                  label: t("account.me.makeMain"),
                  onPress: () => model.account.setMainPhone(id),
                } as const,
              ]),
          ...(verified
            ? []
            : [{ icon: "retry", label: t("account.me.verifyAgain"), onPress: () => router.push(ADD_PHONE) } as const]),
          { icon: "trash", danger: true, label: t("account.me.removePhone"), onPress: () => setIsRemoving(true) },
        ]}
      />
      <ConfirmSheet
        open={isRemoving}
        onClose={() => setIsRemoving(false)}
        title={t("account.me.removePhoneTitle", { number })}
        body={t("account.me.removePhoneBody")}
        confirm={t("account.me.removePhone")}
        danger
        onConfirm={() => model.account.removePhone(id)}
      />
    </View>
  );
}

function MyNostr({ nostr }: Pick<Me, "nostr">) {
  const { t } = useI18n();
  const router = useRouter();
  const [isLeaving, setIsLeaving] = useState(false);
  const connect = () => router.push("/bring/nostr?from=account");
  if (!nostr) return <SettingsRow icon="plus" label={t("account.me.connectNostr")} onPress={connect} />;
  return (
    <>
      <Row
        trailing={
          <Button small kind="raised" label={t("account.me.disconnectNostr")} onPress={() => setIsLeaving(true)} />
        }
      >
        <RowText title={shortNpub(nostr.npub)} note={t(viaKeys[nostr.via])} />
      </Row>
      {!nostr.isReachable && (
        <InfoRow icon="alert" colour="warn">
          {t(nostr.isElsewhere ? "account.me.signerElsewhere" : "account.me.signerAway")}
        </InfoRow>
      )}
      <ConfirmSheet
        open={isLeaving}
        onClose={() => setIsLeaving(false)}
        title={t("account.me.disconnectConfirm.title")}
        body={t("account.me.disconnectConfirm.body")}
        confirm={t("account.me.disconnectConfirm.confirm")}
        danger
        onConfirm={model.nostr.signOut}
      />
    </>
  );
}

export function MeScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useDetailBack("/account");
  const { name, photo, phones, nostr } = useMe();
  return (
    <Screen header={<BackHeader title={t("account.me.heading")} onBack={goBack} />}>
      <Text variant="large" colour="ink2" style={styles.intro}>
        {t("account.me.helper")}
      </Text>
      <View style={styles.group}>
        <MyPhoto hasPhoto={photo !== null} />
        <MyName name={name ?? ""} />
      </View>
      <SectionHeading>{t("account.me.phonesHeading")}</SectionHeading>
      <Joined>
        {phones.map((phone) => (
          <PhoneRow key={phone.id} phone={phone} isOnly={phones.length === 1} />
        ))}
        <SettingsRow icon="plus" label={t("account.me.addPhone")} onPress={() => router.push(ADD_PHONE)} />
      </Joined>
      <SectionHeading>{t("account.me.nostrHeading")}</SectionHeading>
      <MyNostr nostr={nostr} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: 4, paddingBottom: 14 },
  group: { gap: 10 },
  photo: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14, padding: 14 },
  photoButtons: { flex: 1, flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
  problem: { width: "100%" },
});

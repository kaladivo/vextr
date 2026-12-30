import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model } from "@/model";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { ErrorLine } from "@/ui/Notes";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { inviteRoute } from "../parts/openedInvite";

function Buttons({ link, onWrong }: { readonly link: string; readonly onWrong: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const close = useCloseSheet();
  const submit = () => {
    if (model.invites.read(link).type !== "club") return onWrong();
    close(() => router.push(inviteRoute(link)));
  };
  return (
    <>
      <Button label={t("people.clubs.join.submit")} disabled={link.trim() === ""} onPress={submit} />
      <Button
        kind="text"
        icon="qr"
        label={t("people.clubs.join.scanQr")}
        onPress={() => close(() => router.push("/bring/qr?show=scan"))}
      />
    </>
  );
}

/** Reads the link of a club. Its own page asks before joining. */
export function JoinClubSheet({ open, onClose }: { readonly open: boolean; readonly onClose: () => void }) {
  const { t } = useI18n();
  const [link, setLink] = useState("");
  const [isWrong, setIsWrong] = useState(false);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("people.clubs.join.title")}
      intro={t("people.clubs.join.body")}
      footer={<Buttons link={link} onWrong={() => setIsWrong(true)} />}
    >
      <View style={styles.field}>
        <Field
          label={t("people.clubs.join.linkLabel")}
          placeholder={t("people.clubs.join.linkPlaceholder")}
          value={link}
          onChange={(text) => {
            setLink(text);
            setIsWrong(false);
          }}
          invalid={isWrong}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          inputMode="url"
        />
        {isWrong && <ErrorLine>{t("bringPeople.clubConfirm.errors.invalidLink")}</ErrorLine>}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ field: { paddingBottom: 12 } });

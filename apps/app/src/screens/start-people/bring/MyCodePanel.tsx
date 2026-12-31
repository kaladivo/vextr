import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, type MyCode } from "@/model";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Icon } from "@/ui/Icon";
import { Initials } from "@/ui/Photo";
import { QrCode } from "@/ui/QrCode";
import { Row, RowText } from "@/ui/Row";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { nameInput } from "../parts/nameInput";
import { MAX_NICKNAME } from "./NewFriendFields";

/** My nickname. A new one makes a new code, because the name is inside. */
export function Nickname({ code }: { readonly code: MyCode }) {
  const { t } = useI18n();
  const current = code.state === "needs name" ? "" : code.name;
  const [typed, setTyped] = useState<string | null>(code.state === "needs name" ? "" : null);
  const isEditing = typed !== null || code.state === "needs name";
  const save = () => {
    const name = (typed ?? "").trim();
    if (name !== "" && name !== current) model.invites.setMyName(name);
    if (name !== "") setTyped(null);
  };
  return (
    <View>
      {isEditing ? (
        <>
          <Field
            label={t("bringPeople.qr.nicknameLabel")}
            placeholder={t("bringPeople.qr.nicknamePlaceholder")}
            value={typed ?? ""}
            onChange={setTyped}
            maxLength={MAX_NICKNAME}
            {...nameInput}
            enterKeyHint="done"
            autoFocus
            onSubmitEditing={save}
          />
          <Button
            kind={code.state === "needs name" ? "main" : "quiet"}
            small={code.state !== "needs name"}
            label={t(code.state === "needs name" ? "bringPeople.qr.createCode" : "common.actions.save")}
            disabled={(typed ?? "").trim() === ""}
            onPress={save}
            style={styles.save}
          />
        </>
      ) : (
        <Row
          onPress={() => setTyped(current)}
          aria-label={`${t("bringPeople.qr.nicknameLabel")}, ${current}, ${t("common.actions.edit")}`}
          trailing={<Icon name="edit" size={20} colour="ink2" />}
        >
          <RowText label={t("bringPeople.qr.nicknameLabel")} title={current} />
        </Row>
      )}
      <Text variant="meta" colour="ink2" style={styles.helper}>
        {t("bringPeople.qr.nicknameHelper")}
      </Text>
      {code.state === "needs name" && (
        <Text variant="meta" colour="ink2" style={styles.helper}>
          {t("bringPeople.qr.createCodeNote")}
        </Text>
      )}
    </View>
  );
}

/** The code in its tile, or what happened to it. */
export function MyCodePanel({ code }: { readonly code: Exclude<MyCode, { state: "needs name" }> }) {
  const { t } = useI18n();
  const { isWide } = useRoom();
  const newCode = model.invites.newCode;
  if (code.state === "used")
    return (
      <Tile style={styles.tile}>
        <Initials name={code.friend.name} size={96} />
        <View role="status" style={styles.words}>
          <Text variant="heading" level={2} centred>
            {t("bringPeople.qr.success.title")}
          </Text>
          <Text colour="ink2" centred>
            {t("bringPeople.qr.success.body", { name: code.friend.name })}
          </Text>
        </View>
      </Tile>
    );
  const isExpired = code.state === "expired";
  return (
    <Tile style={styles.tile}>
      <QrCode value={code.link} label={t("common.a11y.showQr")} expired={isExpired} />
      <View style={styles.words}>
        {isWide && !isExpired && (
          <Text variant="large" strong centred>
            {t("bringPeople.qr.friendScans")}
          </Text>
        )}
        {!isExpired && (
          <Text variant="meta" colour="ink2" centred>
            {t("bringPeople.qr.expiryNote")}
          </Text>
        )}
      </View>
      <Button
        small={!isExpired}
        kind={isExpired ? "main" : "text"}
        icon="retry"
        label={t("bringPeople.qr.newCode")}
        onPress={newCode}
      />
    </Tile>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: "center", paddingTop: 16, paddingBottom: 12, paddingHorizontal: 16, gap: 10 },
  words: { gap: 4, maxWidth: 300 },
  save: { marginTop: 8 },
  helper: { paddingHorizontal: 4, paddingTop: 10 },
});

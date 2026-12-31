import { setStringAsync } from "expo-clipboard";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { keepTogether, useI18n } from "@/i18n";
import type { PersonToAsk } from "@/model";
import { Button } from "@/ui/Button";
import { Joined } from "@/ui/Joined";
import { Initials } from "@/ui/Photo";
import { Row, RowText } from "@/ui/Row";
import { openApp } from "@/ui/openApp";
import { Sheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { usesMouse } from "@/ui/usesMouse";

export type FriendToAsk = PersonToAsk & { readonly phone: string };

const textMessage = (phone: string, body: string) =>
  `sms:${phone.replace(/\s/g, "")}${Platform.OS === "ios" ? "&" : "?"}body=${encodeURIComponent(body)}`;

/** Opens the call or message app of this phone. Vextr sends nothing itself. */
export function AskFriendSheet({
  friend,
  about,
  onClose,
}: {
  readonly friend: FriendToAsk | null;
  /** The name they showed, when they did. */
  readonly about: string | null;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  // The words stay while the sheet slides away.
  const [last, setLast] = useState(friend);
  if (friend && friend !== last) setLast(friend);
  const message = about
    ? t("chats.reveal.postReveal.askFriendPrefill", { name: about })
    : t("offerDetail.connection.askSheet.prefill");
  return (
    <Sheet
      open={friend !== null}
      onClose={onClose}
      title={about ? t("chats.reveal.postReveal.askFriendTitle") : t("offerDetail.connection.askSheet.title")}
      intro={
        about ? t("chats.reveal.postReveal.askFriendBody", { name: about }) : t("offerDetail.connection.askSheet.body")
      }
      footer={last && <Ways phone={last.phone} message={message} />}
    >
      {last && (
        <View style={styles.content}>
          <Joined>
            <Row leading={<Initials name={last.name} size={40} />}>
              <RowText title={last.name} note={last.phone} />
            </Row>
          </Joined>
          <Tile style={styles.message}>
            <Text selectable variant="large">
              {keepTogether(message)}
            </Text>
          </Tile>
        </View>
      )}
    </Sheet>
  );
}

/** A computer rarely has an app for calls or messages, so there the text is copied. */
function Ways({ phone, message }: { readonly phone: string; readonly message: string }) {
  const { t } = useI18n();
  const [isCopied, setIsCopied] = useState(false);
  if (usesMouse)
    return (
      <Button
        label={isCopied ? t("common.actions.copied") : t("offerDetail.connection.askSheet.copyMessage")}
        {...(isCopied && { icon: "check" })}
        onPress={() => {
          setIsCopied(true);
          void setStringAsync(message);
        }}
      />
    );
  return (
    <>
      <Button
        icon="message"
        label={t("offerDetail.connection.askSheet.message")}
        onPress={() => void openApp(textMessage(phone, message))}
      />
      <View style={styles.gap} />
      <Button
        kind="quiet"
        icon="phone"
        label={t("offerDetail.connection.askSheet.call")}
        onPress={() => void openApp(`tel:${phone.replace(/\s/g, "")}`)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: 10 },
  message: { paddingVertical: 12, paddingHorizontal: 16 },
  gap: { height: 8 },
});

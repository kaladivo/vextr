import { setStringAsync } from "expo-clipboard";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Chat, type Id, type MessageRow, model } from "@/model";
import { type Anchor, Menu, type MenuItem } from "@/ui/Menu";
import { useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { TARGET, Touch } from "@/ui/Touch";
import { usesMouse } from "@/ui/usesMouse";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { ReportChatSheet } from "./ReportChatSheet";

const EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

export type Chosen = { readonly message: MessageRow; readonly anchor: Anchor | null };

/** What can be done with a message: a sheet after a long press, a menu at the button with a mouse. */
export function MessageMenu({
  chat,
  chosen,
  onClose,
  onReply,
}: {
  readonly chat: Chat;
  readonly chosen: Chosen | null;
  readonly onClose: () => void;
  readonly onReply: (message: MessageRow) => void;
}) {
  const { t } = useI18n();
  // The words stay while the sheet slides away.
  const [last, setLast] = useState(chosen);
  if (chosen && chosen !== last) setLast(chosen);
  const [toDelete, setToDelete] = useState<Id | null>(null);
  const [isReporting, setIsReporting] = useState(false);
  if (!last) return null;

  const { id: chatId } = chat;
  const { message, anchor } = last;
  const { content, delivery, mine, id, reactions } = message;
  const isSent = delivery === "sent" || !mine;
  const text = "text" in content ? content.text : null;
  const items: readonly (MenuItem | false)[] = [
    delivery === "failed" && {
      icon: "retry",
      label: t("common.actions.retry"),
      onPress: () => model.chats.retry(chatId, id),
    },
    isSent && { icon: "reply", label: t("chats.chat.actions.reply"), onPress: () => onReply(message) },
    text !== null && {
      icon: "doc",
      label: t("chats.chat.actions.copy"),
      onPress: () => void setStringAsync(text),
    },
    mine &&
      (isSent
        ? { icon: "trash", danger: true, label: t("chats.chat.actions.deleteForBoth"), onPress: () => setToDelete(id) }
        : {
            icon: "trash",
            danger: true,
            label: t("common.actions.delete"),
            onPress: () => model.chats.deleteMessage(chatId, id),
          }),
    !mine && { icon: "alert", danger: true, label: t("chats.chat.report"), onPress: () => setIsReporting(true) },
  ];
  const myEmoji = reactions.find((reaction) => reaction.mine)?.emoji;
  const react = (emoji: string) => {
    onClose();
    model.chats.react(chatId, id, emoji === myEmoji ? null : emoji);
  };
  return (
    <>
      <Menu
        open={chosen !== null}
        anchor={anchor}
        onClose={onClose}
        title={text ?? t("chats.reveal.fields.photo")}
        quoted
        items={items.filter((item) => item !== false)}
      >
        {isSent && <Reactions mine={myEmoji} onChoose={react} />}
      </Menu>
      <ReportChatSheet chat={chat} message={content} open={isReporting} onClose={() => setIsReporting(false)} />
      <ConfirmSheet
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title={t("chats.chat.deleteConfirm.title")}
        body={t("chats.chat.deleteConfirm.body")}
        confirm={t("chats.chat.deleteConfirm.confirm")}
        danger
        onConfirm={() => {
          if (toDelete !== null) model.chats.deleteMessage(chatId, toDelete);
        }}
      />
    </>
  );
}

function Reactions({
  mine,
  onChoose,
}: {
  readonly mine: string | undefined;
  readonly onChoose: (emoji: string) => void;
}) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <View role="group" aria-label={t("chats.chat.actions.react")} style={styles.reactions}>
      {EMOJI.map((emoji) => (
        <Touch
          key={emoji}
          role="button"
          aria-label={`${t("chats.chat.actions.react")} ${emoji}`}
          aria-selected={emoji === mine}
          onPress={() => close(() => onChoose(emoji))}
          background={emoji === mine ? "soft" : "none"}
          style={styles.emoji}
        >
          <Text style={usesMouse ? styles.small : styles.large} cap={1.2}>
            {emoji}
          </Text>
        </Touch>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  reactions: { flexDirection: "row", justifyContent: "space-between", marginBottom: usesMouse ? 4 : 12 },
  emoji: { height: TARGET, minWidth: 36, flex: 1, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  small: { fontSize: 20, lineHeight: 26 },
  large: { fontSize: 28, lineHeight: 36 },
});

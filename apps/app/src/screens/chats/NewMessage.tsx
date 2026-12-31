import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { type I18n, useI18n } from "@/i18n";
import type { Chat, MessageRow, Preview } from "@/model";
import { Text } from "@/ui/Text";
import { chatName, eventWords, previewWords } from "./words";

const newsOf = (i18n: I18n, chat: Chat, { mine, content, delivery }: MessageRow) => {
  if (mine) return delivery === "failed" ? i18n.t("chats.chat.status.failedMouse") : null;
  if (content.type === "event") return eventWords(i18n, content, mine);
  const preview: Preview = "text" in content ? { type: "text", text: content.text, mine } : { type: content.type, mine };
  return `${chatName(i18n, chat)}: ${previewWords(i18n, preview)}`;
};

/**
 * Tells a screen reader in a browser about a new message. The list itself cannot do it: it draws old messages again
 * while it scrolls, and they would be read, too.
 */
export function NewMessage({ chat, messages }: { readonly chat: Chat; readonly messages: readonly MessageRow[] }) {
  const i18n = useI18n();
  const last = messages.at(-1);
  const [first] = useState(last?.id);
  if (Platform.OS !== "web") return null;
  return (
    <View role="status" accessibilityLiveRegion="polite" style={styles.unseen}>
      <Text>{last && last.id !== first && newsOf(i18n, chat, last)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  unseen: { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0 },
});

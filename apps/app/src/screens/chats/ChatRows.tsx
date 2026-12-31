import { StyleSheet, View } from "react-native";
import { keepTogether, useI18n } from "@/i18n";
import type { ChatRow as Row, Id } from "@/model";
import { PersonPicture } from "@/screens/shared/PersonPicture";
import { Button } from "@/ui/Button";
import { ChatRow } from "@/ui/PersonRows";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { Touch } from "@/ui/Touch";
import { chatName, noteWords, offerLine, previewWords } from "./words";

const PICTURE = 48;

export function ChatLine({
  chat,
  href,
  selected,
  onOpen,
}: {
  readonly chat: Row;
  readonly href: string;
  readonly selected: boolean;
  readonly onOpen: (id: Id) => void;
}) {
  const i18n = useI18n();
  const { id, person, at, preview, unread, note, offer } = chat;
  return (
    <ChatRow
      picture={<PersonPicture person={person} size={PICTURE} />}
      name={chatName(i18n, chat)}
      when={i18n.format.when(at)}
      preview={previewWords(i18n, preview)}
      state={noteWords(i18n, note, offer)}
      unread={unread}
      unreadLabel={unread > 0 ? i18n.t("chats.unreadA11y", { count: unread }) : undefined}
      href={href}
      selected={selected}
      onPress={() => onOpen(id)}
    />
  );
}

/** A request that waits for me, with both answers. The rest of the card opens it. */
export function RequestCard({
  chat,
  isFirst,
  onOpen,
  onAccept,
  onDecline,
}: {
  readonly chat: Row;
  /** Only the first one has the orange button. */
  readonly isFirst: boolean;
  readonly onOpen: (id: Id) => void;
  readonly onAccept: (id: Id) => void;
  readonly onDecline: (id: Id) => void;
}) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const { id, person, at, preview, offer } = chat;
  const name = chatName(i18n, chat);
  const about = offerLine(i18n, offer);
  const message = previewWords(i18n, preview);
  return (
    <Tile style={styles.card}>
      <Touch
        onPress={() => onOpen(id)}
        aria-label={[name, about, message, format.when(at)].join(", ")}
        style={styles.open}
      >
        <View style={styles.head}>
          <PersonPicture person={person} size={PICTURE} />
          <View style={styles.grow}>
            <View style={styles.nameLine}>
              <Text variant="large" strong style={styles.name}>
                {name}
              </Text>
              <Text variant="meta" colour="ink2" style={styles.when}>
                {format.when(at)}
              </Text>
            </View>
            <Text variant="meta" colour="ink2">
              {about}
            </Text>
          </View>
        </View>
        <Text variant="large" numberOfLines={4}>
          {keepTogether(message)}
        </Text>
      </Touch>
      <View style={styles.answers}>
        <Button kind="raised" small grow label={t("chats.request.decline")} onPress={() => onDecline(id)} />
        <Button
          kind={isFirst ? "main" : "raised"}
          small
          grow
          label={t("chats.request.accept")}
          onPress={() => onAccept(id)}
        />
      </View>
    </Tile>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 12, marginBottom: 8 },
  open: { gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8 },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 105 },
  when: { marginLeft: "auto" },
  answers: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

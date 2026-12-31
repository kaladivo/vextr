import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { requestConnectionWords } from "@/i18n/words";
import type { ChatRow } from "@/model";
import { sorted } from "@/model/list";
import { PersonPicture } from "@/screens/shared/PersonPicture";
import { useFolded } from "@/screens/shared/useFolded";
import { Button } from "@/ui/Button";
import { Joined } from "@/ui/Joined";
import { SectionHeading } from "@/ui/Notes";
import { arrow, Row } from "@/ui/Row";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";

const isWaiting = ({ note }: ChatRow) => note === "new request";
const waitingFirst = (a: ChatRow, b: ChatRow) => Number(isWaiting(b)) - Number(isWaiting(a));

/** Who asked about my offer. Those who wait for an answer are first and have a button. */
export function Requests({ chats }: { readonly chats: readonly ChatRow[] }) {
  const { t } = useI18n();
  const { shown, isFolded, showAll } = useFolded(sorted(chats, waitingFirst));
  if (chats.length === 0) return null;
  const waiting = shown.filter(isWaiting);
  const answered = shown.filter((chat) => !isWaiting(chat));
  return (
    <View>
      <SectionHeading>{t("chats.sections.requests")}</SectionHeading>
      <View style={styles.requests}>
        {waiting.map((chat, index) => (
          <Request key={chat.id} chat={chat} isFirst={index === 0} />
        ))}
        {answered.length > 0 && (
          <Joined>
            {answered.map((chat) => (
              <Answered key={chat.id} chat={chat} />
            ))}
          </Joined>
        )}
        {isFolded && (
          <Button kind="quiet" small label={t("chats.request.showAll", { count: chats.length })} onPress={showAll} />
        )}
      </View>
    </View>
  );
}

const useWho = ({ person, connections: [closest] }: ChatRow) => {
  const i18n = useI18n();
  return person.known?.name ?? (closest ? requestConnectionWords(i18n, closest) : i18n.t("chats.hiddenName"));
};

const useOpenChat = ({ id }: ChatRow) => {
  const router = useRouter();
  return () => router.push({ pathname: "/chat/[id]", params: { id } });
};

const messageOf = ({ preview }: ChatRow) => (preview.type === "text" ? preview.text : "");

function Request({ chat, isFirst }: { readonly chat: ChatRow; readonly isFirst: boolean }) {
  const { t } = useI18n();
  const who = useWho(chat);
  return (
    <Tile style={styles.request}>
      <View style={styles.who}>
        <PersonPicture person={chat.person} />
        <Text strong style={styles.grow}>
          {who}
        </Text>
      </View>
      <Text selectable numberOfLines={4}>
        {messageOf(chat)}
      </Text>
      <Button
        kind={isFirst ? "main" : "raised"}
        small
        label={t("chats.trade.pinned.reviewAction")}
        spokenLabel={`${t("chats.trade.pinned.reviewAction")}, ${who}`}
        onPress={useOpenChat(chat)}
      />
    </Tile>
  );
}

function Answered({ chat }: { readonly chat: ChatRow }) {
  const who = useWho(chat);
  const message = messageOf(chat);
  return (
    <Row
      onPress={useOpenChat(chat)}
      aria-label={[who, message].filter(Boolean).join(", ")}
      leading={<PersonPicture person={chat.person} size={40} />}
      trailing={arrow}
    >
      <Text strong>{who}</Text>
      {message !== "" && (
        <Text variant="meta" colour="ink2" numberOfLines={1}>
          {message}
        </Text>
      )}
    </Row>
  );
}

const styles = StyleSheet.create({
  requests: { gap: 8 },
  request: { padding: 14, gap: 10 },
  who: { flexDirection: "row", alignItems: "center", gap: 10 },
  grow: { flex: 1 },
});

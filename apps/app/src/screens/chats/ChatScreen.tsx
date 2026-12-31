import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Chat, useChat } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { UrgentNotice } from "@/shell/OfflineNotice";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Intro } from "@/ui/Notes";
import { overPage, Screen } from "@/ui/Screen";
import { usePane } from "@/ui/theme";
import { ChatAside } from "./ChatAside";
import { ChatTop } from "./ChatTop";
import { ClosedPage, RequestPage } from "./RequestPage";
import { Conversation } from "./Conversation";
import { useTradeActions } from "./useTradeActions";

/** From here the offer, the trade and the reveal stand beside the messages. */
const ASIDE_FROM = 740;
const WIDE_ASIDE_FROM = 1000;

export function ChatScreen({ id }: { readonly id: string }) {
  const page = useChat(id);
  // The next chat takes the place of this one without a new screen, so the key starts it from the beginning.
  if (page.state === "ready") return <ChatPage key={id} chat={page.chat} />;
  return <NoChat isLoading={page.state === "loading"} />;
}

function NoChat({ isLoading }: { readonly isLoading: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const back = useDetailBack("/chats");
  return (
    <Screen header={<BackHeader onBack={back} />}>
      {!isLoading && (
        <>
          <Intro title={t("chats.gone.title")}>{t("chats.gone.body")}</Intro>
          <Button kind="quiet" label={t("chats.title")} onPress={() => router.dismissTo("/chats")} />
        </>
      )}
    </Screen>
  );
}

function ChatPage({ chat }: { readonly chat: Chat }) {
  const { width } = usePane();
  const trade = useTradeActions(chat);
  const hasAside = width >= ASIDE_FROM;
  const { type } = chat.phase;
  return (
    <Screen scrolls={false} wide isChat>
      <View style={styles.page}>
        <View style={styles.main}>
          <View style={styles.column}>
            <ChatTop chat={chat} />
            <UrgentNotice />
          </View>
          {type === "open" || type === "left" || type === "blocked" ? (
            <Conversation chat={chat} trade={trade} hasAside={hasAside} />
          ) : type === "asked me" || type === "asked them" ? (
            <RequestPage chat={chat} hasAside={hasAside} />
          ) : (
            <ClosedPage chat={chat} hasAside={hasAside} />
          )}
        </View>
        {hasAside && <ChatAside chat={chat} trade={trade} width={width >= WIDE_ASIDE_FROM ? 360 : 320} />}
      </View>
      {trade.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: "row" },
  main: { flex: 1, minWidth: 0 },
  column: { ...overPage, width: "100%", maxWidth: 776, alignSelf: "center" },
});

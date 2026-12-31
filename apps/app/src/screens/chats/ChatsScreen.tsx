import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { useDeferredValue, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type ChatList, type ChatRow, type Id, model, useChats } from "@/model";
import { useFolded } from "@/screens/shared/useFolded";
import { STARTS_AGAIN, useListTop } from "@/screens/shared/useListTop";
import { useDetail } from "@/shell/navigation";
import { OfflineNotice } from "@/shell/OfflineNotice";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { listKeyboard } from "@/ui/keyboard";
import { SectionHeading } from "@/ui/Notes";
import { Screen, UNDER_HEADER } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { radius, space, useColours, useRoom } from "@/ui/theme";
import { ChatLine, RequestCard } from "./ChatRows";
import { ChatsHeader } from "./ChatsHeader";
import { DeclineSheet } from "./DeclineSheet";
import { celebrate } from "./useTrade";

type Item =
  | { readonly type: "all requests"; readonly id: "all" }
  | { readonly type: "heading"; readonly id: "requests" | "chats" }
  | { readonly type: "request" | "chat"; readonly id: Id; readonly chat: ChatRow };

/** The page is called Chats already, so without requests there is no heading. */
const itemsOf = (requests: readonly ChatRow[], isFolded: boolean, chats: readonly ChatRow[]): readonly Item[] => {
  const rows = chats.map((chat) => ({ type: "chat", id: chat.id, chat }) as const);
  if (requests.length === 0) return rows;
  return [
    { type: "heading", id: "requests" },
    ...requests.map((chat) => ({ type: "request", id: chat.id, chat }) as const),
    ...(isFolded ? [{ type: "all requests", id: "all" } as const] : []),
    ...(rows.length > 0 ? [{ type: "heading", id: "chats" } as const, ...rows] : []),
  ];
};

const typeOf = ({ type }: Item) => type;
const keyOf = ({ type, id }: Item) => `${type} ${id}`;

export function ChatsScreen() {
  const { t } = useI18n();
  const { isWide } = useRoom();
  const [search, setSearch] = useState("");
  const applied = useDeferredValue(search);
  const list = useChats(applied);
  const rows = useListTop<Item>(applied);
  const { openId, open, hrefOf } = useDetail("chat");
  const [declining, setDeclining] = useState<Id | null>(null);
  const { requests, chats, isLoading, empty } = list;
  const { shown, isFolded, showAll } = useFolded(requests, applied === "");
  const items = itemsOf(shown, isFolded, chats);
  const accept = (id: Id) => {
    model.chats.accept(id);
    celebrate();
    open(id);
  };
  const isBare = isLoading || empty === "no chats";
  return (
    <Screen
      scrolls={false}
      header={
        <>
          <ChatsHeader canSearch={!isBare} search={search} onSearch={setSearch} />
          <OfflineNotice />
        </>
      }
    >
      {isLoading || empty ? (
        <NoRows list={list} onClear={() => setSearch("")} />
      ) : (
        <FlashList
          ref={rows}
          maintainVisibleContentPosition={STARTS_AGAIN}
          data={items}
          extraData={openId}
          keyExtractor={keyOf}
          getItemType={typeOf}
          renderItem={({ item }) => {
            if (item.type === "heading") return <SectionHeading>{t(`chats.sections.${item.id}`)}</SectionHeading>;
            if (item.type === "all requests")
              return <Button kind="quiet" label={t("chats.request.showAll", { count: requests.length })} onPress={showAll} />;
            // Beside the page of a request the row only opens it, because the answers are there.
            return item.type === "request" && !isWide ? (
              <RequestCard
                chat={item.chat}
                isFirst={item.id === requests[0]?.id}
                onOpen={open}
                onAccept={accept}
                onDecline={setDeclining}
              />
            ) : (
              <ChatLine chat={item.chat} href={hrefOf(item.id)} selected={item.id === openId} onOpen={open} />
            );
          }}
          drawDistance={400}
          {...listKeyboard}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={isWide}
          contentContainerStyle={styles.list}
        />
      )}
      <DeclineSheet chatId={declining} onClose={() => setDeclining(null)} />
    </Screen>
  );
}

function NoRows({ list: { isLoading, empty }, onClear }: { readonly list: ChatList; readonly onClear: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const { hasRail } = useRoom();
  if (isLoading) return <Loading />;
  const copy = empty === "no chats" ? "noChats" : "noSearchResults";
  return (
    <ScrollView contentContainerStyle={styles.empty} keyboardShouldPersistTaps="handled">
      {empty === "no chats" && !hasRail && <Crowd picture="two" height={190} />}
      <View style={styles.words}>
        <Text variant="empty">{t(`chats.empty.${copy}.title`)}</Text>
        <Text variant="large" colour="ink2">
          {t(`chats.empty.${copy}.body`)}
        </Text>
      </View>
      {empty === "no chats" ? (
        <Button label={t("chats.empty.noChats.action")} onPress={() => router.navigate("/market")} />
      ) : (
        <Button kind="quiet" label={t("chats.empty.noSearchResults.action")} onPress={onClear} />
      )}
    </ScrollView>
  );
}

const PLACEHOLDERS = [0.7, 0.5, 0.6, 0.45, 0.65];

function Loading() {
  const colours = useColours();
  const bar = { backgroundColor: colours.raised };
  return (
    <View aria-busy style={styles.loading}>
      {PLACEHOLDERS.map((width) => (
        <View key={width} style={styles.placeholder}>
          <View style={[styles.face, bar]} />
          <View style={styles.bars}>
            <View style={[styles.bar, bar, { width: `${width * 100}%` }]} />
            <View style={[styles.bar, bar, { width: `${width * 70}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.margin, paddingTop: UNDER_HEADER, paddingBottom: 30 },
  empty: { paddingHorizontal: space.margin, paddingTop: UNDER_HEADER + 4, paddingBottom: 30, gap: 10 },
  words: { gap: 6, paddingHorizontal: 6, paddingTop: 14, paddingBottom: 8 },
  loading: { paddingHorizontal: space.margin + 4, paddingTop: UNDER_HEADER + 16 },
  placeholder: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 76 },
  face: { width: 48, height: 48, borderRadius: radius.small },
  bars: { flex: 1, gap: 10 },
  bar: { height: 12, borderRadius: 6 },
});

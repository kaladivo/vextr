import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type I18n, keepTogether, useI18n } from "@/i18n";
import { type Chat, type ChatPhase, model, useMessages } from "@/model";
import { Button } from "@/ui/Button";
import { Bubble } from "@/ui/chat/Bubble";
import { Icon, type IconName } from "@/ui/Icon";
import { InfoRow, Note, SectionHeading } from "@/ui/Notes";
import { Text } from "@/ui/Text";
import { space, useColours, useRoom } from "@/ui/theme";
import { useMoreBelow } from "@/ui/useMoreBelow";
import { Tile } from "@/ui/Tile";
import { AskFriendSheet, type FriendToAsk } from "@/screens/shared/AskFriendSheet";
import { useOpenOffer } from "./ChatTop";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { ChatConnections } from "./Connections";
import { DeclineSheet } from "./DeclineSheet";
import { OfferTile } from "./OfferTile";
import { celebrate } from "./useTrade";
import { chatName } from "./words";

const DAY = 24 * 60 * 60;

type PageProps = { readonly chat: Chat; readonly hasAside: boolean };

/** A request that waits for my answer or for theirs. There is no composer before both agree to talk. */
export function RequestPage({ chat, hasAside }: PageProps) {
  const { t } = useI18n();
  const [isAsking, setIsAsking] = useState(false);
  const { id, phase } = chat;
  const stopAsking = () => setIsAsking(false);
  if (phase.type === "asked me")
    return (
      <Page
        chat={chat}
        hasAside={hasAside}
        footer={
          <>
            <View style={styles.answers}>
              <Button kind="quiet" grow label={t("chats.request.decline")} onPress={() => setIsAsking(true)} />
              <Button
                grow
                label={t("chats.request.accept")}
                onPress={() => {
                  model.chats.accept(id);
                  celebrate();
                }}
              />
            </View>
            <Note>{t("chats.request.acceptNote")}</Note>
          </>
        }
      >
        <DeclineSheet chatId={isAsking ? id : null} onClose={stopAsking} />
      </Page>
    );
  return (
    <Page
      chat={chat}
      hasAside={hasAside}
      footer={<Button kind="quiet" label={t("chats.request.cancelRequest")} onPress={() => setIsAsking(true)} />}
    >
      <Status icon="time" title={t("chats.request.sentTitle")} lines={[t("chats.request.sentBody")]} />
      <InfoRow icon="hidden">{t("offerDetail.footer.whatTheySee")}</InfoRow>
      <ConfirmSheet
        open={isAsking}
        onClose={stopAsking}
        title={t("chats.request.cancelConfirm.title")}
        body={t("chats.request.cancelConfirm.body")}
        confirm={t("chats.request.cancelConfirm.confirm")}
        keep={t("chats.request.cancelConfirm.keep")}
        danger
        onConfirm={() => model.chats.cancelRequest(id)}
      />
    </Page>
  );
}

/** Declined, cancelled, or the offer ended before there was an answer. */
export function ClosedPage({ chat, hasAside }: PageProps) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Page
      chat={chat}
      hasAside={hasAside}
      footer={
        !chat.offer.mine && (
          <Button kind="quiet" label={t("chats.empty.noChats.action")} onPress={() => router.dismissTo("/market")} />
        )
      }
    >
      <ClosedStatus phase={chat.phase} />
    </Page>
  );
}

function Page({
  chat,
  hasAside,
  footer,
  children,
}: PageProps & { readonly footer: ReactNode; readonly children: ReactNode }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const { hasMore, scrollProps } = useMoreBelow();
  const { isWide } = useRoom();
  const messages = useMessages(chat.id);
  const openOffer = useOpenOffer(chat.offer);
  const [asked, setAsked] = useState<FriendToAsk | null>(null);
  const isForMe = chat.phase.type === "asked me";
  return (
    <>
      <ScrollView
        {...scrollProps}
        keyboardShouldPersistTaps="handled"
        style={styles.fill}
        contentContainerStyle={[styles.content, hasAside && styles.atBottom]}
        showsVerticalScrollIndicator={isWide}
      >
        {!hasAside && <OfferTile offer={chat.offer} onPress={openOffer} />}
        {!hasAside && isForMe && chat.connections.length > 0 && (
          <View>
            <SectionHeading>{t("market.filters.connection.label")}</SectionHeading>
            <ChatConnections chat={chat} onAsk={setAsked} />
          </View>
        )}
        <View style={styles.messages}>
          {messages.map(({ id, mine, content, delivery, at }) =>
            content.type === "request" || content.type === "text" ? (
              <Bubble
                key={id}
                mine={mine}
                theirName={chatName(i18n, chat)}
                text={content.text}
                delivery={delivery}
                time={mine ? `${t("chats.chat.status.sent")} · ${format.when(at)}` : format.time(at)}
                maxWidth={hasAside ? 460 : 300}
                {...(delivery === "failed" && { onPress: () => model.chats.retry(chat.id, id) })}
              />
            ) : null,
          )}
        </View>
        {children}
      </ScrollView>
      {footer && (
        <View style={[styles.line, { borderColor: hasMore ? colours.raised : "transparent" }]}>
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.margin) }]}>{footer}</View>
        </View>
      )}
      <AskFriendSheet friend={asked} about={null} onClose={() => setAsked(null)} />
    </>
  );
}

type StatusWords = { readonly icon: IconName; readonly title: string; readonly lines: readonly string[] };

const statusWords = ({ t }: I18n, phase: ChatPhase): StatusWords | null => {
  switch (phase.type) {
    case "declined": {
      const { by, reason, askAgainAt } = phase;
      const days = askAgainAt === null ? 0 : Math.ceil((askAgainAt - Date.now() / 1000) / DAY);
      const why = by === "me" ? t("chats.closed.youDeclined") : t("chats.request.declinedNoReason");
      return {
        icon: "close",
        title: t("chats.request.declinedTitle"),
        lines: [
          reason ? t("chats.request.declinedWithReason", { reason }) : why,
          ...(days > 0 ? [t("chats.request.cooldownNote", { count: days })] : []),
        ],
      };
    }
    case "cancelled":
      return {
        icon: "close",
        title: t("chats.request.cancelledTitle"),
        lines: [t(phase.by === "me" ? "chats.request.cancelledByYou" : "chats.request.cancelledBody")],
      };
    case "offer ended":
      return { icon: "time", title: t("chats.request.endedTitle"), lines: [t("chats.request.endedBody")] };
    case "left":
      return {
        icon: "close",
        title: t("chats.closed.title"),
        lines: [t(phase.by === "me" ? "chats.chat.youLeft" : "chats.chat.otherLeft")],
      };
    case "blocked":
      return { icon: "close", title: t("chats.closed.blocked"), lines: [t("chats.closed.youBlocked")] };
    default:
      return null;
  }
};

/** Why nothing more can be written here. */
export function ClosedStatus({ phase }: { readonly phase: ChatPhase }) {
  const status = statusWords(useI18n(), phase);
  return status && <Status {...status} />;
}

function Status({ icon, title, lines }: StatusWords) {
  return (
    <Tile style={styles.status}>
      <View style={styles.statusTitle}>
        <Icon name={icon} size={20} />
        <Text variant="large" strong style={styles.shrink}>
          {title}
        </Text>
      </View>
      {lines.map((line) => (
        <Text key={line} variant="large" colour="ink2">
          {keepTogether(line)}
        </Text>
      ))}
    </Tile>
  );
}

const column = { width: "100%", maxWidth: 776, alignSelf: "center", paddingHorizontal: space.margin } as const;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { ...column, paddingBottom: 16, flexGrow: 1 },
  atBottom: { justifyContent: "flex-end" },
  messages: { paddingVertical: 16, gap: 6 },
  line: { borderTopWidth: 2, marginTop: -2 },
  footer: { ...column, paddingTop: 12 },
  answers: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  status: { paddingVertical: 14, paddingHorizontal: 16, gap: 2 },
  statusTitle: { flexDirection: "row", alignItems: "center", gap: 10 },
  shrink: { flexShrink: 1 },
});

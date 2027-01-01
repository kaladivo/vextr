import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useI18n } from "@/i18n";
import type { Chat } from "@/model";
import { TradeSummary, TradeTerms } from "@/ui/chat/Trade";
import { Joined } from "@/ui/Joined";
import { SectionHeading } from "@/ui/Notes";
import { usePageTop } from "@/ui/Screen";
import { AskFriendSheet, type FriendToAsk } from "@/screens/shared/AskFriendSheet";
import { useOpenOffer } from "./ChatTop";
import { ChatConnections } from "./Connections";
import { OfferTile } from "./OfferTile";
import { RevealLine } from "./RevealLine";
import { SafetyLines } from "./Safety";
import type { TradeActions } from "./useTradeActions";

/** Beside the messages: the offer, the trade and the reveal, always open. */
export function ChatAside({
  chat,
  trade,
  width,
}: {
  readonly chat: Chat;
  readonly trade: TradeActions;
  readonly width: number;
}) {
  const { t } = useI18n();
  const openOffer = useOpenOffer(chat.offer);
  const [asked, setAsked] = useState<FriendToAsk | null>(null);
  const isOpen = chat.phase.type === "open";
  const pageTop = usePageTop();
  return (
    <ScrollView
      style={[styles.aside, { width, marginTop: -pageTop }]}
      contentContainerStyle={[styles.content, { paddingTop: pageTop + 4 }]}
    >
      <Joined>
        <OfferTile offer={chat.offer} onPress={openOffer} narrow />
        {isOpen && <TradeSummary {...trade.summary} beside />}
        {isOpen && <RevealLine chat={chat} />}
      </Joined>
      {isOpen && chat.trade.state !== "done" && <SafetyLines tips={chat.safety} />}
      {!isOpen && (chat.trade.state === "agreed" || chat.trade.state === "done") && (
        <>
          <SectionHeading>{t("chats.trade.rowLabel")}</SectionHeading>
          <TradeTerms lines={trade.summary.lines} />
        </>
      )}
      {!isOpen && chat.connections.length > 0 && (
        <>
          <SectionHeading>{t("market.filters.connection.label")}</SectionHeading>
          <ChatConnections chat={chat} limit={3} onAsk={setAsked} />
          <AskFriendSheet friend={asked} about={chat.person.known?.name ?? null} onClose={() => setAsked(null)} />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  aside: { flexGrow: 0, flexShrink: 0 },
  content: { paddingLeft: 8, paddingRight: 16, paddingBottom: 24 },
});

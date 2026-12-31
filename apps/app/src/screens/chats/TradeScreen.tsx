import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useI18n } from "@/i18n";
import { type Chat, model } from "@/model";
import { Button } from "@/ui/Button";
import { deliveryWords } from "@/ui/chat/Bubble";
import { TradeTerms } from "@/ui/chat/Trade";
import { ErrorLine, InfoRow } from "@/ui/Notes";
import { arrow, Row } from "@/ui/Row";
import { SheetScreen, useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { Icon } from "@/ui/Icon";
import { useIsSettled } from "@/ui/useIsSettled";
import { RevealLine } from "./RevealLine";
import { DoneSheet } from "./DoneSheet";
import { OpenChat } from "./OpenChat";
import { SafetyLines, SafetySheet, safetyTitle } from "./Safety";
import { type TradeView, useCalendar, useTrade } from "./useTrade";

export function TradeScreen({ id, reveal }: { readonly id: string; readonly reveal?: string }) {
  return <OpenChat id={id}>{(chat) => <Trade chat={chat} showsReveal={reveal !== undefined} />}</OpenChat>;
}

/** All terms, what they were before, and what matters for them. */
function Trade({ chat, showsReveal }: { readonly chat: Chat; readonly showsReveal: boolean }) {
  const i18n = useI18n();
  const { t } = i18n;
  const trade = useTrade(chat);
  const waiting = deliveryWords(i18n, chat.unsent.trade);
  const { state, lines } = trade;
  const isOpen = chat.phase.type === "open";
  const intros = {
    nothingYet: "chats.trade.pinned.propose",
    theyProposed: "chats.trade.sheet.subtitle",
    youProposed: "chats.trade.pinned.waiting",
    changed: "chats.trade.pinned.reviewChange",
    agreed: "chats.trade.sheet.subtitle",
    done: "chats.trade.done.body",
  } as const;
  return (
    <SheetScreen
      fallback={{ pathname: "/chat/[id]", params: { id: chat.id } }}
      title={t("chats.trade.sheet.title")}
      intro={t(intros[state])}
      footer={isOpen ? <Actions chat={chat} trade={trade} /> : undefined}
    >
      <TradeTerms lines={lines} />
      {waiting !== undefined ? (
        <InfoRow icon="time">{waiting}</InfoRow>
      ) : (
        (state === "agreed" || state === "done") && <AgreedLine isDone={state === "done"} />
      )}
      {state !== "done" && <SafetyLines tips={chat.safety} />}
      {isOpen && state !== "done" && state !== "nothingYet" && <SafetyRow chat={chat} />}
      {isOpen && showsReveal && <RevealBelow chat={chat} />}
    </SheetScreen>
  );
}

function AgreedLine({ isDone }: { readonly isDone: boolean }) {
  const { t } = useI18n();
  return (
    <Animated.View entering={FadeIn.duration(160)} style={styles.agreed} role="status">
      <Icon name="check" size={20} colour="ok" />
      <Text strong colour="ok">
        {t(isDone ? "chats.trade.states.done" : "chats.trade.states.agreed")}
      </Text>
    </Animated.View>
  );
}

function SafetyRow({ chat: { safety } }: { readonly chat: Chat }) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <View style={styles.row}>
      <Row
        compact
        leading={<Icon name="help" size={20} colour="ink2" />}
        trailing={arrow}
        onPress={() => setIsOpen(true)}
      >
        <Text strong>{t(safetyTitle(safety))}</Text>
      </Row>
      <SafetySheet tips={safety} open={isOpen} onClose={() => setIsOpen(false)} />
    </View>
  );
}

function RevealBelow({ chat }: { readonly chat: Chat }) {
  const close = useCloseSheet();
  return (
    <View style={styles.row}>
      <RevealLine chat={chat} beforeOpen={close} />
    </View>
  );
}

function Actions({ chat, trade }: { readonly chat: Chat; readonly trade: TradeView }) {
  const { t } = useI18n();
  const router = useRouter();
  const close = useCloseSheet();
  const calendar = useCalendar(chat.id);
  const [isFinishing, setIsFinishing] = useState(false);
  const { state, agreeLabel, agree, keepAgreed, problem, hasTime } = trade;
  const { id, offer } = chat;
  const isSettled = useIsSettled(state);
  const settled = (press: () => void) => () => {
    if (isSettled()) press();
  };
  const propose = () => close(() => router.push({ pathname: "/chat/[id]/propose", params: { id } }));
  const suggest = <Button kind="text" label={t("chats.trade.sheet.changeButton")} onPress={settled(propose)} />;
  const keep = keepAgreed && (
    <Button kind="quiet" label={t("chats.trade.pinned.keepAgreed")} onPress={settled(keepAgreed)} />
  );
  switch (state) {
    case "nothingYet":
      return <Button label={t("chats.trade.pinned.proposeAction")} onPress={propose} />;
    case "theyProposed":
    case "changed":
      return (
        <>
          {problem && <ErrorLine>{problem}</ErrorLine>}
          <Button label={agreeLabel} onPress={agree} />
          {keep}
          {suggest}
        </>
      );
    case "youProposed":
      return (
        <>
          {keep}
          <Button kind="quiet" label={t("chats.trade.sheet.changeButton")} onPress={propose} />
        </>
      );
    case "agreed":
      return (
        <>
          {calendar.notice?.isError && <ErrorLine>{calendar.notice.text}</ErrorLine>}
          {calendar.notice && !calendar.notice.isError && <InfoRow icon="check">{calendar.notice.text}</InfoRow>}
          <View style={styles.buttons}>
            {hasTime && !(calendar.notice && !calendar.notice.isError) && (
              <Button
                kind="quiet"
                icon="calendar"
                label={t("chats.trade.pinned.addCalendar")}
                onPress={settled(calendar.add)}
              />
            )}
            <Button
              kind="quiet"
              icon="check"
              label={t("chats.trade.pinned.markDone")}
              onPress={settled(() => setIsFinishing(true))}
            />
          </View>
          {suggest}
          <DoneSheet chat={chat} open={isFinishing} onClose={() => setIsFinishing(false)} />
        </>
      );
    case "done":
      return offer.mine && offer.status === "active" ? (
        <Button
          kind="quiet"
          label={t("chats.trade.done.endOffer")}
          onPress={() => close(() => model.offers.end(offer.id))}
        />
      ) : (
        <Button kind="quiet" label={t("common.actions.close")} onPress={() => close()} />
      );
  }
}

const styles = StyleSheet.create({
  agreed: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 12, paddingHorizontal: 6 },
  row: { marginTop: 12 },
  buttons: { gap: 8, paddingTop: 4 },
});

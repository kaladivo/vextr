import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { useIsFocused } from "expo-router";
import { type ReactNode, type RefObject, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  type ScrollViewInstance,
  StyleSheet,
  type TextInputInstance,
  useWindowDimensions,
  View,
  type ViewInstance,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useI18n } from "@/i18n";
import { type Chat, type MessageRow, model, type Photo, type PickedPhoto, useMessages } from "@/model";
import { LightStatusBar } from "@/screens/shared/photos/LightStatusBar";
import { Button } from "@/ui/Button";
import { TradeBlock, TradeStrip } from "@/ui/chat/Trade";
import { TradeDock } from "@/ui/chat/TradeDock";
import { IconButton } from "@/ui/IconButton";
import { chatScroll, OnKeyboard, useCovered } from "@/ui/keyboard";
import { Snack } from "@/ui/Messages";
import { underHeader } from "@/ui/Screen";
import { Badge } from "@/ui/TabBar";
import { space, useColours, usePane, useRoom } from "@/ui/theme";
import { SendingPhoto } from "./ChatPhoto";
import { ComposerArea } from "./ComposerArea";
import { useDraft } from "./draft";
import { type MessageActions, MessageLine } from "./MessageLine";
import { type Chosen, MessageMenu } from "./MessageMenu";
import { NewMessage } from "./NewMessage";
import { PhotoViewer } from "./PhotoViewer";
import { ClosedStatus } from "./RequestPage";
import { RevealLine } from "./RevealLine";
import { useMessageKeys } from "./useMessageKeys";
import type { TradeActions } from "./useTradeActions";
import { chatName } from "./words";

/** Messages closer together than this share one time. */
const PAUSE = 10 * 60;
/** Scrolled up on purpose, and so far up that the way back needs a button. */
const AWAY = 60;
const FAR = 500;
/** Under this height of a browser window the messages need all the room. */
const LOW_WINDOW = 600;

const keyOf = ({ id }: MessageRow) => id;
const typeOf = ({ content }: MessageRow) => content.type;

const endsGroup = (message: MessageRow, next: MessageRow | undefined) =>
  !next || next.startsDay || next.content.type === "event" || next.at - message.at > PAUSE;

const isToday = ({ at }: MessageRow) => new Date(at * 1000).toDateString() === new Date().toDateString();

/** The messages with the trade over them, and below them the composer or the reason why there is none. */
export function Conversation({
  chat,
  trade,
  hasAside,
}: {
  readonly chat: Chat;
  readonly trade: TradeActions;
  readonly hasAside: boolean;
}) {
  const { id, phase, unread } = chat;
  const colours = useColours();
  const { t } = useI18n();
  const messages = useMessages(id);
  const isFocused = useIsFocused();
  const list = useRef<FlashListRef<MessageRow>>(null);
  const field = useRef<TextInputInstance>(null);
  const draft = useDraft(id);
  const [isTyping, setIsTyping] = useState(false);
  const [distance, setDistance] = useState<"end" | "away" | "far">("end");
  const [isAtGap, setIsAtGap] = useState(false);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [sending, setSending] = useState<readonly PickedPhoto[]>([]);

  const last = messages.at(-1);
  const lastId = last?.id;
  const isMine = last?.mine ?? false;
  const isSeen = isFocused && distance === "end";
  useEffect(() => {
    if (isSeen && unread > 0) model.chats.markRead(id);
  }, [id, isSeen, unread]);

  const seen = useRef(lastId);
  useEffect(() => {
    if (seen.current === lastId) return;
    seen.current = lastId;
    if (isMine) list.current?.scrollToEnd({ animated: true });
  }, [isMine, lastId]);
  useEffect(() => {
    if (sending.length > 0) list.current?.scrollToEnd({ animated: true });
  }, [sending.length]);

  const { replyTo, setReplyTo } = draft;
  // An effect, because the menu that closes gives the focus back to the message first.
  const answered = useRef(replyTo);
  useEffect(() => {
    if (replyTo && replyTo !== answered.current) field.current?.focus();
    answered.current = replyTo;
  }, [replyTo]);

  const actions = useMemo<MessageActions>(
    () => ({
      onReply: setReplyTo,
      onMenu: (message, anchor) => setChosen({ message, anchor }),
      onOpenPhoto: setPhoto,
    }),
    [setReplyTo],
  );

  // The back button of Android hides the keyboard and leaves the field active.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const listener = Keyboard.addListener("keyboardDidHide", Keyboard.dismiss);
    return () => listener.remove();
  }, []);

  const covered = useCovered();
  const isAtEnd = useRef(true);
  const lastScroll = useRef({ y: 0, height: 0 });
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>, gap: number) => {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    const { y } = contentOffset;
    const left = contentSize.height + covered() - layoutMeasurement.height - y;
    const { height } = contentSize;
    // Only a scroll up leaves the end. When the trade or a new message changes the height, the list may move by itself.
    if (left <= AWAY) isAtEnd.current = true;
    else if (y < lastScroll.current.y && height === lastScroll.current.height) isAtEnd.current = false;
    lastScroll.current = { y, height };
    setDistance(isAtEnd.current ? "end" : left > FAR ? "far" : "away");
    setIsAtGap(y < gap);
  };
  const keepEnd = () => {
    if (!isAtEnd.current) return;
    const scroller = list.current?.getNativeScrollRef() as ScrollViewInstance | null | undefined;
    scroller?.scrollToEnd({ animated: false });
  };

  const page = useRef<ViewInstance>(null);
  useMessageKeys(page);

  const isOpen = phase.type === "open";
  return (
    <>
      <View ref={page} style={[styles.column, styles.fill]}>
        <Dock chat={chat} trade={trade} hasAside={hasAside} folded={isTyping || (distance !== "end" && !isAtGap)}>
          {(paddingTop, gap, pinned) => (
            <Messages
              list={list}
              messages={messages}
              sending={sending}
              chat={chat}
              actions={isOpen ? actions : undefined}
              paddingTop={paddingTop}
              gap={gap}
              pinned={pinned}
              onScroll={onScroll}
              onResize={keepEnd}
            />
          )}
        </Dock>
      </View>
      <OnKeyboard style={[styles.column, { backgroundColor: colours.page }]}>
        <View pointerEvents="box-none" style={styles.above}>
          {(distance === "far" || (distance === "away" && unread > 0)) && (
            <ToNewest unread={unread} onPress={() => list.current?.scrollToEnd({ animated: true })} />
          )}
          {trade.notice && <Snack key={trade.notice.text} text={trade.notice.text} onEnd={trade.forgetNotice} />}
        </View>
        {isOpen ? (
          <ComposerArea chat={chat} draft={draft} fieldRef={field} onFocusChange={setIsTyping} setSending={setSending} />
        ) : (
          <View style={styles.closed}>
            <ClosedStatus chat={chat} />
            {phase.type === "blocked" && (
              <Button kind="quiet" label={t("people.blocked.unblock")} onPress={() => model.chats.unblock(id)} />
            )}
          </View>
        )}
      </OnKeyboard>
      <NewMessage chat={chat} messages={messages} />
      <MessageMenu chat={chat} chosen={chosen} onClose={() => setChosen(null)} onReply={actions.onReply} />
      <LightStatusBar on={photo !== null} />
      {photo && <PhotoViewer photo={photo} onClose={() => setPhoto(null)} />}
    </>
  );
}

function Dock({
  chat,
  trade,
  hasAside,
  folded,
  children,
}: {
  readonly chat: Chat;
  readonly trade: TradeActions;
  readonly hasAside: boolean;
  readonly folded: boolean;
  readonly children: (paddingTop: number, gap: number, pinned: ReactNode) => ReactNode;
}) {
  const { height } = useWindowDimensions();
  const { hasRail } = useRoom();
  const { summary, changed, onReview } = trade;
  const { phase, reveal } = chat;
  const isOpen = phase.type === "open";
  // What was agreed on stays readable after somebody left.
  const hasStrip = isOpen || summary.state === "agreed" || summary.state === "done";
  if (hasAside || !hasStrip)
    return (
      <View style={[styles.fill, underHeader]}>
        <TradeDock block={null} strip={null} folded={false}>
          {children}
        </TradeDock>
      </View>
    );
  const strip = (
    <View style={styles.strip}>
      <TradeStrip state={summary.state} unsent={summary.unsent} changed={changed} canWait={summary.canWait} onReview={onReview} />
      {isOpen && reveal.question.state === "they asked" && (
        <View style={styles.inStrip}>
          <RevealLine chat={chat} />
        </View>
      )}
    </View>
  );
  return (
    <TradeDock
      block={
        isOpen ? (
          <TradeBlock {...summary} reveal={<RevealLine chat={chat} />} />
        ) : (
          strip
        )
      }
      strip={strip}
      folded={folded || (hasRail && height < LOW_WINDOW)}
    >
      {children}
    </TradeDock>
  );
}

function Messages({
  list,
  messages,
  sending,
  chat,
  actions,
  paddingTop,
  gap,
  pinned,
  onScroll,
  onResize,
}: {
  readonly list: RefObject<FlashListRef<MessageRow> | null>;
  readonly messages: readonly MessageRow[];
  readonly sending: readonly PickedPhoto[];
  readonly chat: Chat;
  readonly actions: MessageActions | undefined;
  readonly paddingTop: number;
  readonly gap: number;
  readonly pinned: ReactNode;
  readonly onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>, gap: number) => void;
  readonly onResize: () => void;
}) {
  const i18n = useI18n();
  const pane = usePane();
  const { hasRail } = useRoom();
  const theirName = chatName(i18n, chat);
  const maxWidth = hasRail ? Math.min(460, pane.width * 0.78) : 290;
  const keepEnd = useEffectEvent((_room: number) => onResize());
  // A browser reports a new height of the content, but not of the room above it.
  useEffect(() => keepEnd(paddingTop), [paddingTop]);
  return (
    <FlashList
      {...chatScroll}
      ref={list}
      data={messages}
      extraData={`${maxWidth} ${theirName}`}
      keyExtractor={keyOf}
      getItemType={typeOf}
      renderItem={({ item, index }) => (
        <MessageLine
          chatId={chat.id}
          message={item}
          theirName={theirName}
          showsTime={endsGroup(item, messages[index + 1])}
          showsDay={item.startsDay && (index > 0 || !isToday(item))}
          maxWidth={maxWidth}
          actions={actions}
        />
      )}
      ListHeaderComponent={<>{pinned}</>}
      ListHeaderComponentStyle={styles.header}
      ListFooterComponent={
        <View style={styles.sending}>
          {sending.map((photo) => (
            <SendingPhoto key={photo.uri} photo={photo} maxWidth={maxWidth} />
          ))}
        </View>
      }
      maintainVisibleContentPosition={position}
      onScroll={(event) => onScroll(event, gap)}
      scrollEventThrottle={32}
      // A frame later Android has the new height, too.
      onContentSizeChange={() => requestAnimationFrame(onResize)}
      onLayout={() => requestAnimationFrame(onResize)}
      drawDistance={600}
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={hasRail}
      contentContainerStyle={{ paddingTop, paddingBottom: 10, paddingHorizontal: space.margin }}
    />
  );
}

const position = { startRenderingFromBottom: true };

function ToNewest({ unread, onPress }: { readonly unread: number; readonly onPress: () => void }) {
  const colours = useColours();
  const { t } = useI18n();
  return (
    <Animated.View
      entering={FadeIn.duration(160)}
      exiting={FadeOut.duration(160)}
      style={[styles.newest, { backgroundColor: colours.raised, borderColor: colours.page }]}
    >
      <View style={styles.down}>
        <IconButton
          icon="back"
          size={22}
          label={[t("common.a11y.newestMessage"), unread > 0 && t("chats.unreadA11y", { count: unread })].filter(Boolean).join(", ")}
          onPress={onPress}
        />
      </View>
      {unread > 0 && (
        <View pointerEvents="none" style={styles.unread}>
          <Badge count={unread} />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { width: "100%", maxWidth: 776, alignSelf: "center" },
  closed: { gap: 8, paddingHorizontal: space.margin, paddingTop: space.seam, paddingBottom: 24 },
  // Its box would keep what is pinned from staying in view.
  header: { display: "contents" },
  sending: { gap: 6 },
  above: { position: "absolute", bottom: "100%", left: 0, right: 0 },
  strip: { gap: 2 },
  inStrip: { marginHorizontal: space.margin },
  newest: { position: "absolute", right: 12, bottom: 8, borderRadius: 26, borderWidth: 4 },
  down: { transform: [{ rotate: "-90deg" }] },
  unread: { position: "absolute", top: -8, left: 0, right: 0, alignItems: "center" },
});

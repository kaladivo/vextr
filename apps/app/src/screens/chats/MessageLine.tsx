import { impactAsync } from "expo-haptics";
import { useRouter } from "expo-router";
import { memo, type ReactNode, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Id, type MessageRow, model, type Photo } from "@/model";
import { Bubble, SystemLine } from "@/ui/chat/Bubble";
import { IconButton } from "@/ui/IconButton";
import { type Anchor, useAnchor } from "@/ui/Menu";
import { usesMouse } from "@/ui/usesMouse";
import { inviteRoute } from "@/screens/start-people/parts/openedInvite";
import { ChatPhoto } from "./ChatPhoto";
import { SwipeToReply } from "./SwipeToReply";
import { dayWords, eventWords, inviteIn, previewWords } from "./words";

export type MessageActions = {
  readonly onReply: (message: MessageRow) => void;
  /** Without an anchor, as after a long press, the menu is a sheet. */
  readonly onMenu: (message: MessageRow, anchor: Anchor | null) => void;
  readonly onOpenPhoto: (photo: Photo) => void;
};

type Props = {
  /** Nothing can be done with the messages of a closed chat. */
  readonly actions: MessageActions | undefined;
  readonly chatId: Id;
  readonly message: MessageRow;
  /** Who wrote what is not mine. */
  readonly theirName: string;
  readonly showsTime: boolean;
  readonly showsDay: boolean;
  readonly maxWidth: number;
};

/** One line of the conversation. Memoized, because a long chat gets a new list with every message. */
export const MessageLine = memo(function MessageLine({ message, showsDay, ...rest }: Props) {
  const i18n = useI18n();
  return (
    <View {...(message.content.type !== "event" && { dataSet: { message: "" } })} style={styles.line}>
      {showsDay && <SystemLine>{dayWords(i18n, message.at)}</SystemLine>}
      <Content message={message} {...rest} />
    </View>
  );
});

function Content({ chatId, message, theirName, showsTime, maxWidth, actions }: Omit<Props, "showsDay">) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const router = useRouter();
  const { content, mine, delivery, replyTo, reactions, id } = message;

  if (content.type === "event") {
    const isDone = content.event === "agreed" ? content.isCurrent : content.event !== "proposed";
    return (
      <SystemLine done={isDone} delivery={delivery} onRetry={() => model.chats.retry(chatId, id)}>
        {eventWords(i18n, content, mine)}
      </SystemLine>
    );
  }

  const isDeleted = content.type === "deleted";
  const time = showsTime ? { time: format.time(message.at) } : {};
  if (isDeleted) return <Bubble mine={mine} theirName={theirName} quiet text={t("chats.chat.deletedPlaceholder")} {...time} />;

  const openMenu = () => {
    if (Platform.OS === "web") ignoreRelease();
    else void impactAsync();
    actions?.onMenu(message, null);
  };
  const found = content.type === "photo" ? null : inviteIn(i18n, content.text);
  const link = found && found.invite.problem !== "own code" ? found.invite.link : null;
  const bubble = {
    mine,
    theirName,
    delivery,
    maxWidth,
    reactions: reactions.map(({ emoji }) => emoji),
    ...time,
    ...(replyTo && {
      quote: {
        sender: replyTo.preview.mine ? t("chats.chat.you") : theirName,
        text: previewWords(i18n, replyTo.preview),
      },
    }),
    ...(link !== null && { onPress: () => router.push(inviteRoute(link)) }),
    ...(actions && delivery === "failed" && { onPress: () => model.chats.retry(chatId, id) }),
    ...(actions &&
      !usesMouse && {
        onLongPress: openMenu,
        accessibilityActions: [{ name: "longpress", label: t("common.a11y.moreOptions") }],
        onAccessibilityAction: openMenu,
      }),
  };
  const shown =
    content.type === "photo" ? (
      <ChatPhoto {...bubble} photo={content.photo} onOpen={actions?.onOpenPhoto} />
    ) : (
      <Bubble
        {...bubble}
        text={found ? found.rest || undefined : content.text}
        card={
          found && {
            icon: "people",
            title: found.title,
            action: link !== null && t("common.actions.open"),
          }
        }
      />
    );
  if (!actions) return shown;
  const reply = () => actions.onReply(message);
  return usesMouse ? (
    <WithButtons mine={mine} onReply={reply} onMenu={(anchor) => actions.onMenu(message, anchor)}>
      {shown}
    </WithButtons>
  ) : (
    <SwipeToReply onReply={reply}>{shown}</SwipeToReply>
  );
}

/** The sheet of the menu comes up under the finger, and lifting it would press what is there. */
const ignoreRelease = () =>
  document.addEventListener("touchend", (release) => release.preventDefault(), { once: true, passive: false });

/** Reply and More beside the message, while the pointer or the focus is on it. */
function WithButtons({
  mine,
  onReply,
  onMenu,
  children,
}: {
  readonly mine: boolean;
  readonly onReply: () => void;
  readonly onMenu: (anchor: Anchor) => void;
  readonly children: ReactNode;
}) {
  const { t } = useI18n();
  const { ref, measure } = useAnchor();
  const [isPointed, setIsPointed] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  return (
    <View
      onPointerEnter={() => setIsPointed(true)}
      onPointerLeave={() => setIsPointed(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      style={[styles.withButtons, mine && styles.mine]}
    >
      <View style={styles.bubble}>{children}</View>
      <View style={[styles.buttons, !isPointed && !isFocused && styles.unseen]}>
        <IconButton icon="reply" label={t("common.a11y.reply")} onPress={onReply} />
        <View ref={ref}>
          <IconButton icon="more" label={t("common.a11y.moreOptions")} onPress={() => measure(onMenu)} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { paddingBottom: 6 },
  withButtons: { flexDirection: "row", alignItems: "center", gap: 4 },
  mine: { flexDirection: "row-reverse" },
  bubble: { flexShrink: 1, minWidth: 0 },
  buttons: { flexDirection: "row", gap: 2 },
  unseen: { opacity: 0 },
});

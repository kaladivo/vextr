import { type ReactNode, useId } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { type I18n, keepTogether, useI18n } from "@/i18n";
import type { Delivery } from "@/model/chats";
import { Icon, type IconName } from "../Icon";
import { Photo, type PhotoSource } from "../Photo";
import { Text } from "../Text";
import { useColours } from "../theme";
import { usesMouse } from "../usesMouse";
import { Touch, type TouchProps } from "../Touch";

export type BubbleProps = {
  readonly mine: boolean;
  /** Who wrote it when it is not mine, for screen readers. Without it the person is hidden. */
  readonly theirName?: string;
  /** The message. A photo can come with or without it. */
  readonly text?: string | undefined;
  /** Small, below the text. */
  readonly note?: string;
  /** For something that is not the message itself, such as "Message deleted". */
  readonly quiet?: boolean;
  readonly photo?: { readonly source: PhotoSource; readonly aspect: number; readonly label: string };
  /** What a link in the message opens, instead of the link. */
  readonly card?: { readonly icon: IconName; readonly title: string; readonly action: string | false } | null;
  /** The message this one answers, in one line. */
  readonly quote?: { readonly sender: string; readonly text: string };
  readonly reactions?: readonly string[];
  /** Under the last message of a group. */
  readonly time?: string;
  /** Only for my messages. */
  readonly delivery?: Delivery | null;
  /** Tries again when it failed. */
  readonly onPress?: (() => void) | undefined;
  readonly onLongPress?: (() => void) | undefined;
  /** Wider next to a list than on a phone. */
  readonly maxWidth?: number;
} & Pick<TouchProps, "accessibilityActions" | "onAccessibilityAction">;

/** Undefined when it is out. */
export const deliveryWords = ({ t }: I18n, delivery: Delivery | null) => {
  switch (delivery) {
    case "failed":
      return t(usesMouse ? "chats.chat.status.failedMouse" : "chats.chat.status.failed");
    case "waiting":
      return t("everywhere.queuedWrites.label");
    case "sending":
    case "late":
      return t(`chats.chat.status.${delivery}`);
    case "not saved":
      return t("chats.chat.status.notSaved");
    default:
      return undefined;
  }
};

function Status({ delivery, words }: { readonly delivery: Delivery | null; readonly words: string | undefined }) {
  const hasFailed = delivery === "failed" || delivery === "not saved";
  return words === undefined ? null : (
    <View style={styles.status}>
      {hasFailed && <Icon name="alert" size={16} colour="bad" />}
      {(delivery === "waiting" || delivery === "late") && <Icon name="time" size={14} colour="ink2" />}
      <Text variant={hasFailed ? "meta" : "time"} strong={hasFailed} colour={hasFailed ? "bad" : "ink2"}>
        {words}
      </Text>
    </View>
  );
}

/** Mine is soft and right, theirs is a tile and left. The bubble and the line below it are one target. */
export function Bubble({
  mine,
  theirName,
  text,
  note,
  quiet = false,
  photo,
  card,
  quote,
  reactions = [],
  time,
  delivery = null,
  onPress,
  onLongPress,
  maxWidth = 290,
  accessibilityActions,
  onAccessibilityAction,
}: BubbleProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const colours = useColours();
  const contentId = useId();
  const status = deliveryWords(i18n, delivery) ?? time;
  const author = mine ? t("chats.chat.you") : (theirName ?? t("chats.hiddenName"));
  const label = [
    author,
    quote && `${t("chats.chat.replyingTo", { sender: quote.sender })}, ${quote.text}`,
    photo?.label,
    text,
    note,
    card?.title,
    card?.action,
    ...reactions,
    status,
  ]
    .filter(Boolean)
    .join(", ");
  const ink = mine ? "onsoft" : "ink";
  const ink2 = mine ? "onsoft2" : "ink2";
  const content = (
    <>
      <View id={contentId} style={[styles.bubble, photo && styles.photoBubble, { backgroundColor: colours[mine ? "soft" : "tile"] }]}>
        {quote && (
          <View style={[styles.quote, photo && styles.padded, { borderColor: colours[ink2] }]}>
            <Text variant="meta" strong colour={ink2} numberOfLines={2}>
              {quote.sender}
            </Text>
            <Text variant="meta" colour={ink2} numberOfLines={1}>
              {quote.text}
            </Text>
          </View>
        )}
        {photo && (
          <Photo source={photo.source} label={photo.label} style={[styles.photo, { aspectRatio: photo.aspect }]} />
        )}
        {text !== undefined && (
          <View style={photo && styles.padded}>
            <Text selectable={usesMouse} variant="large" colour={quiet ? ink2 : ink}>
              {keepTogether(text)}
            </Text>
            {note !== undefined && (
              <Text variant="meta" colour={ink2}>
                {note}
              </Text>
            )}
          </View>
        )}
        {card && (
          <View style={[styles.card, text !== undefined && styles.belowText]}>
            <Icon name={card.icon} size={22} colour={ink} />
            <View style={styles.cardWords}>
              <Text variant="large" strong colour={ink}>
                {card.title}
              </Text>
              {card.action && (
                <Text strong colour={ink} style={styles.cardAction}>
                  {card.action}
                </Text>
              )}
            </View>
          </View>
        )}
      </View>
      {reactions.length > 0 && (
        <View style={[styles.reactions, { backgroundColor: colours.raised, borderColor: colours.page }]}>
          <Text variant="meta">{reactions.join(" ")}</Text>
        </View>
      )}
      <Status delivery={delivery} words={status} />
    </>
  );
  const style = [styles.message, { maxWidth }, mine ? styles.mine : styles.theirs];
  if (!onPress && !onLongPress)
    return (
      // A browser reads what is inside a group as well, but with the focus on it only what describes it.
      <View
        accessible
        role="group"
        aria-label={Platform.OS === "web" ? author : label}
        {...{ "aria-describedby": contentId }}
        style={style}
      >
        {content}
      </View>
    );
  return (
    <Touch
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      aria-label={label}
      style={style}
    >
      {content}
    </Touch>
  );
}

/** A line from the app itself, in the middle: "Request accepted". `delivery` is for one that I caused. */
export function SystemLine({
  children,
  done = false,
  delivery = null,
  onRetry,
}: {
  readonly children: ReactNode;
  readonly done?: boolean;
  readonly delivery?: Delivery | null;
  readonly onRetry?: () => void;
}) {
  const words = deliveryWords(useI18n(), delivery);
  return (
    <View style={styles.systemLines}>
      <View style={styles.system}>
        {done && words === undefined && <Icon name="check" size={16} colour="ok" />}
        <Text variant="meta" colour="ink2" centred>
          {children}
        </Text>
      </View>
      {delivery === "failed" ? (
        <Touch onPress={onRetry}>
          <Status delivery={delivery} words={words} />
        </Touch>
      ) : (
        <Status delivery={delivery} words={words} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  message: { minHeight: 44, justifyContent: "center", borderRadius: 20 },
  mine: { alignSelf: "flex-end", alignItems: "flex-end" },
  theirs: { alignSelf: "flex-start", alignItems: "flex-start" },
  bubble: { borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14, maxWidth: "100%" },
  photoBubble: { paddingVertical: 0, paddingHorizontal: 0, overflow: "hidden" },
  padded: { marginHorizontal: 14, marginVertical: 10 },
  photo: { width: 260 },
  card: { flexDirection: "row", gap: 10, paddingVertical: 2 },
  belowText: { marginTop: 8 },
  cardWords: { flexShrink: 1, gap: 4 },
  cardAction: { textDecorationLine: "underline" },
  quote: { borderLeftWidth: 2, paddingLeft: 8, marginBottom: 6 },
  reactions: {
    marginTop: -8,
    marginHorizontal: 10,
    borderRadius: 12,
    borderWidth: 2,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  status: { flexDirection: "row", alignItems: "center", gap: 5, paddingTop: 4, paddingHorizontal: 4, paddingLeft: 14 },
  systemLines: { alignItems: "center", marginVertical: 6 },
  system: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 16,
  },
});

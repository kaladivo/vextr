import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { TodoDot } from "./Notes";
import { arrow, Row, RowText } from "./Row";
import { Text } from "./Text";
import { radius, useRoom } from "./theme";
import { Badge } from "./TabBar";
import { Switch } from "./Toggle";
import { Touch } from "./Touch";

/** A friend, a contact or a club on the page, without a background. */
export function PersonRow({
  picture,
  name,
  note,
  on,
  spokenLabel,
  selected,
  href,
  onPress,
}: {
  /** RoundPhoto, Initials, HiddenAvatar or ClubPicture. */
  readonly picture: ReactNode;
  readonly name: string;
  readonly note?: string;
  /** With a value it is a switch, without one it opens something. */
  readonly on?: boolean;
  readonly spokenLabel?: string;
  /** With a value the page opens next to this list, so there is no arrow. */
  readonly selected?: boolean | undefined;
  readonly href?: string;
  readonly onPress?: () => void;
}) {
  const isSwitch = on !== undefined;
  return (
    <View style={styles.person}>
      <Row
        background="none"
        selected={selected}
        leading={picture}
        onPress={onPress}
        href={href}
        aria-label={spokenLabel ?? [name, note].filter(Boolean).join(", ")}
        {...(isSwitch && { role: "switch", "aria-checked": on })}
        trailing={isSwitch ? <Switch on={on} /> : onPress && selected === undefined ? arrow : undefined}
      >
        <RowText title={name} note={note} selected={selected} />
      </Row>
    </View>
  );
}

export type ChatRowState = {
  /** `todo` is the orange dot of something that waits for you. */
  readonly mark?: IconName | "todo";
  readonly text: string;
  /** Quiet, after the text: "Request accepted · Gravel bike". */
  readonly detail?: string | undefined;
  readonly tone: "todo" | "ok" | "quiet";
};

/** One chat: who, when, the last message, and the most important thing to know. */
export function ChatRow({
  picture,
  name,
  when,
  preview,
  state,
  unread = 0,
  unreadLabel,
  selected = false,
  href,
  onPress,
}: {
  readonly picture: ReactNode;
  readonly name: string;
  readonly when: string;
  readonly preview: string;
  readonly state?: ChatRowState;
  /** With new messages the preview is bold, too. */
  readonly unread?: number;
  /** "2 unread messages" */
  readonly unreadLabel?: string | undefined;
  readonly selected?: boolean;
  readonly href?: string;
  readonly onPress: () => void;
}) {
  const { isNarrow } = useRoom();
  const ink = selected ? "onsoft" : "ink";
  const ink2 = selected ? "onsoft2" : "ink2";
  const colour = state?.tone === "ok" && !selected ? "ok" : state?.tone === "quiet" ? ink2 : ink;
  return (
    <Touch
      onPress={onPress}
      href={href}
      aria-selected={selected}
      aria-label={[name, unreadLabel, state?.text, state?.detail, preview, when].filter(Boolean).join(", ")}
      background={selected ? "soft" : "none"}
      style={styles.chat}
    >
      {picture}
      <View style={styles.grow}>
        <View style={styles.nameLine}>
          <View style={styles.name}>
            <Text variant="large" strong colour={ink}>
              {name}
            </Text>
          </View>
          <Text variant="meta" colour={ink2} style={styles.when}>
            {when}
          </Text>
        </View>
        <View style={styles.previewLine}>
          <Text numberOfLines={isNarrow ? 2 : 1} strong={unread > 0} colour={unread > 0 ? ink : ink2} style={styles.preview}>
            {preview}
          </Text>
          {unread > 0 && <Badge count={unread} />}
        </View>
        {state && (
          <View style={styles.state}>
            {state.mark === "todo" ? <TodoDot /> : state.mark && <Icon name={state.mark} size={14} colour={colour} />}
            <Text
              variant="meta"
              strong={state.tone !== "quiet"}
              colour={colour}
              style={styles.shrink}
              numberOfLines={state.detail === undefined ? 2 : 1}
            >
              {state.text}
              {state.detail !== undefined && (
                <Text variant="meta" colour={ink2}>
                  {` · ${state.detail}`}
                </Text>
              )}
            </Text>
          </View>
        )}
      </View>
    </Touch>
  );
}

const styles = StyleSheet.create({
  person: { marginHorizontal: -10 },
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  chat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 76,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginHorizontal: -4,
    borderRadius: radius.card,
  },
  nameLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8 },
  name: { flexGrow: 1, flexShrink: 1, flexBasis: 105 },
  when: { marginLeft: "auto" },
  previewLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  preview: { flex: 1, minWidth: 0 },
  state: { flexDirection: "row", alignItems: "center", gap: 5 },
});

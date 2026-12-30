import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { radius, useColours } from "./theme";
import { Tile } from "./Tile";
import { TARGET, Touch } from "./Touch";

/** Under the header of a list: no connection, or a storage that will not last. Goes away by itself. */
export function OfflineBanner({
  title,
  note,
  icon = "offline",
  action,
}: {
  readonly title: string;
  readonly note?: string;
  readonly icon?: IconName;
  readonly action?: { readonly label: string; readonly onPress: () => void } | undefined;
}) {
  return (
    <Animated.View exiting={FadeOut.duration(200)} role="status" accessibilityLiveRegion="polite">
      <Tile style={styles.banner}>
        <Icon name={icon} size={22} colour="warn" />
        <View style={styles.bannerWords}>
          <Text strong>{title}</Text>
          {note !== undefined && (
            <Text variant="meta" colour="ink2">
              {note}
            </Text>
          )}
        </View>
        {action && (
          <Touch onPress={action.onPress} aria-label={action.label} style={styles.bannerAction}>
            <Text strong style={styles.underlined}>
              {action.label}
            </Text>
          </Touch>
        )}
      </Tile>
    </Animated.View>
  );
}

/** "3 new offers", over the top of the list. */
export function FloatingPill({
  label,
  icon = "retry",
  onPress,
}: {
  readonly label: string;
  readonly icon?: IconName;
  readonly onPress: () => void;
}) {
  const colours = useColours();
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(160)} style={styles.floating}>
      <Touch
        onPress={onPress}
        aria-label={label}
        style={[styles.pill, { backgroundColor: colours.ink, borderColor: colours.page }]}
      >
        <Icon name={icon} size={16} colour="page" />
        <Text strong colour="page">
          {label}
        </Text>
      </Touch>
    </Animated.View>
  );
}

const SNACK_TIME = 5000;

/** What just happened, with a way to take it back: "Offer hidden. Undo". Stands at the bottom of its screen. */
export function Snack({
  text,
  action,
  onEnd,
}: {
  readonly text: string;
  readonly action?: { readonly label: string; readonly onPress: () => void };
  readonly onEnd: () => void;
}) {
  const colours = useColours();
  useEffect(() => {
    const timer = setTimeout(onEnd, SNACK_TIME);
    return () => clearTimeout(timer);
  }, [onEnd]);
  return (
    <Animated.View
      entering={FadeIn.duration(160)}
      exiting={FadeOut.duration(160)}
      role="status"
      accessibilityLiveRegion="polite"
      style={[styles.snack, { backgroundColor: colours.ink }]}
    >
      <View style={styles.grow}>
        <Text strong colour="page">
          {text}
        </Text>
      </View>
      {action && (
        <Touch onPress={action.onPress} aria-label={action.label} style={styles.snackAction}>
          <Text strong colour="page" style={styles.underlined}>
            {action.label}
          </Text>
        </Touch>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  banner: {
    marginHorizontal: 16,
    marginBottom: 8,
    minHeight: 52,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 12,
    paddingVertical: 4,
    paddingLeft: 14,
    paddingRight: 4,
  },
  bannerWords: { flexGrow: 1, flexShrink: 1, flexBasis: 150, minWidth: 0, paddingVertical: 4, paddingRight: 10 },
  bannerAction: { minHeight: TARGET, justifyContent: "center", paddingHorizontal: 10, marginLeft: "auto" },
  floating: { position: "absolute", top: 4, alignSelf: "center" },
  pill: {
    minHeight: TARGET,
    borderRadius: 26,
    borderWidth: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  snack: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 12,
    minHeight: 52,
    borderRadius: radius.button,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 4,
    paddingVertical: 4,
  },
  snackAction: { minHeight: TARGET, justifyContent: "center", paddingHorizontal: 12 },
  underlined: { textDecorationLine: "underline" },
});

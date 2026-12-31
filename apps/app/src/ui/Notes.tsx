import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { type Colour, useColours, usePane } from "./theme";
import { TARGET, Touch } from "./Touch";

/** From here a page alone in the window has a larger heading. */
const LARGE_FROM = 700;

/** The heading in the page and one paragraph below it. */
export function Intro({
  title,
  level,
  children,
}: {
  readonly title: string;
  /** 2 below the title of the page. */
  readonly level?: 2;
  readonly children?: ReactNode;
}) {
  const { isAlone, width } = usePane();
  return (
    <View style={styles.intro}>
      <Text variant={isAlone && width >= LARGE_FROM ? "display" : "heading"} level={level}>
        {title}
      </Text>
      {children !== undefined && (
        <Text variant="large" colour="ink2">
          {children}
        </Text>
      )}
    </View>
  );
}

/** A quiet heading over a group of rows, with an optional action such as "See all". */
export function SectionHeading({
  children,
  action,
}: {
  readonly children: string;
  readonly action?: { readonly label: string; readonly icon?: IconName; readonly onPress: () => void };
}) {
  return (
    <View style={styles.section}>
      <Text variant="meta" strong colour="ink2" level={2} style={styles.grow}>
        {children}
      </Text>
      {action && (
        <Touch onPress={action.onPress} aria-label={action.label} style={styles.sectionAction}>
          {action.icon && <Icon name={action.icon} size={16} />}
          <Text strong>{action.label}</Text>
        </Touch>
      )}
    </View>
  );
}

/** A quiet fact with an icon, without a background. */
export function InfoRow({
  icon,
  title,
  children,
  colour = "ink2",
}: {
  readonly icon: IconName;
  readonly title?: string;
  readonly children: ReactNode;
  /** `ink` for the safety lines, `warn` for a caution. */
  readonly colour?: Extract<Colour, "ink" | "ink2" | "warn">;
}) {
  return (
    <View style={styles.info}>
      <Icon name={icon} size={20} colour={colour === "ink" ? "ink2" : colour} />
      <View style={styles.grow}>
        {title !== undefined && <Text strong>{title}</Text>}
        <Text variant="meta" colour={colour}>
          {children}
        </Text>
      </View>
    </View>
  );
}

/** What went wrong and what to do about it. Screen readers say it when it appears. */
export function ErrorLine({ children }: { readonly children: string }) {
  return (
    <View role="alert" accessibilityLiveRegion="polite" style={styles.error}>
      <Icon name="alert" size={18} colour="bad" />
      <Text variant="meta" strong colour="bad" style={styles.grow}>
        {children}
      </Text>
    </View>
  );
}

/** Small centred text under a button. */
export function Note({ children }: { readonly children: string }) {
  return (
    <Text variant="meta" colour="ink2" centred style={styles.note}>
      {children}
    </Text>
  );
}

/** Always next to the same numbers in words, so it has no label of its own. */
export function ProgressBar({ part, all }: { readonly part: number; readonly all: number }) {
  const colours = useColours();
  const share = all > 0 ? Math.min(1, part / all) : 0;
  return (
    <View
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={all}
      aria-valuenow={part}
      style={[styles.bar, { backgroundColor: colours.raised }]}
    >
      <Animated.View style={[styles.bar, styles.part, { width: `${share * 100}%`, backgroundColor: colours.ink }]} />
    </View>
  );
}

/** The mark of something that waits for you: it changed, or it is not done. */
export function TodoDot() {
  const colours = useColours();
  return <View style={[styles.todo, { backgroundColor: colours.act, borderColor: colours.ink }]} />;
}

/** The state of a server. Always next to the same state in words. */
export function StatusDot({ colour }: { readonly colour: "ok" | "warn" | "bad" | "ink2" }) {
  const colours = useColours();
  return <View style={[styles.dot, { backgroundColor: colours[colour] }]} />;
}

const styles = StyleSheet.create({
  intro: { gap: 6, paddingHorizontal: 4, paddingTop: 4, paddingBottom: 16 },
  section: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 4,
    paddingTop: 10,
  },
  sectionAction: {
    minHeight: TARGET,
    minWidth: TARGET,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
  },
  grow: { flex: 1, minWidth: 0 },
  info: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingTop: 12, paddingHorizontal: 4 },
  error: { flexDirection: "row", alignItems: "flex-start", gap: 6, paddingTop: 10, paddingHorizontal: 4 },
  note: { marginTop: 10, marginHorizontal: 12 },
  bar: { height: 8, borderRadius: 4, overflow: "hidden" },
  part: { transitionProperty: "width", transitionDuration: 240 },
  todo: { width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});

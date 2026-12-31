import { Platform, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { space, useColours } from "./theme";
import { Touch } from "./Touch";

export type Destination = {
  readonly icon: IconName;
  readonly label: string;
  /** For screen readers, with the badge in words. */
  readonly spokenLabel: string;
  readonly chosen: boolean;
  readonly badge?: number;
  /** The address of the place, for a new tab. */
  readonly href?: string;
  readonly onPress: () => void;
};

const fade = { transitionProperty: "backgroundColor", transitionDuration: 160 } as const;

export function Badge({ count }: { readonly count: number }) {
  const colours = useColours();
  return (
    <View style={[styles.badge, { backgroundColor: colours.ink }]} aria-hidden>
      <Text variant="badge" colour="page">
        {count > 99 ? "99+" : count}
      </Text>
    </View>
  );
}

/** Icon in a pill with the word under it, in the tab bar and in the narrow rail. */
export function Tab({
  tab: { icon, label, spokenLabel, chosen, badge = 0, href, onPress },
  role,
  style,
}: {
  readonly tab: Destination;
  readonly role: "tab" | "link";
  readonly style?: StyleProp<ViewStyle>;
}) {
  const colours = useColours();
  return (
    <Touch
      role={role}
      href={href}
      aria-selected={chosen}
      aria-label={spokenLabel}
      onPress={onPress}
      style={[styles.tab, style]}
    >
      <Animated.View style={[styles.pill, fade, { backgroundColor: chosen ? colours.soft : colours.page }]}>
        <Icon name={icon} size={22} colour={chosen ? "onsoft" : "ink2"} />
        {badge > 0 && (
          <View style={styles.badgePlace}>
            <Badge count={badge} />
          </View>
        )}
      </Animated.View>
      <Text variant="tab" centred colour={chosen ? "ink" : "ink2"} numberOfLines={1}>
        {label}
      </Text>
    </Touch>
  );
}

/** The bottom of the three main screens on a phone. */
export function TabBar({ tabs }: { readonly tabs: readonly Destination[] }) {
  const colours = useColours();
  const { bottom } = useSafeAreaInsets();
  // The line of an iPhone needs less room than its inset, also in a browser. The three buttons of Android fill all of it.
  const free = Platform.OS === "android" ? bottom : bottom - 8;
  return (
    <View
      role="tablist"
      style={[styles.bar, { backgroundColor: colours.page, paddingBottom: Math.max(free, 8) }]}
    >
      {tabs.map(({ href: _href, ...tab }) => (
        <Tab key={tab.label} tab={tab} role="tab" style={styles.grow} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", paddingTop: space.seam, paddingHorizontal: 8 },
  grow: { flex: 1, minWidth: 0 },
  tab: { minHeight: 50, alignItems: "center", gap: 2 },
  pill: { width: 58, height: 30, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  badgePlace: { position: "absolute", top: -4, left: 40 },
  badge: {
    minWidth: 18,
    minHeight: 18,
    borderRadius: 12,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
});

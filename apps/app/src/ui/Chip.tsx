import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { radius, space } from "./theme";
import { TARGET, Touch } from "./Touch";

type ChipProps = {
  readonly label: string;
  readonly chosen: boolean;
  readonly onPress: () => void;
  /** `one` when choosing this chip gives up another one. */
  readonly choice?: "many" | "one";
  /** Equal widths and no tick, for two or three tabs. */
  readonly tab?: boolean;
  readonly disabled?: boolean;
};

export function Chip({ label, chosen, onPress, choice = "many", tab = false, disabled = false }: ChipProps) {
  const colour = chosen ? "onsoft" : "ink";
  return (
    <Touch
      onPress={onPress}
      disabled={disabled}
      dimmed={disabled}
      role={tab ? "tab" : choice === "one" ? "radio" : "checkbox"}
      aria-label={label}
      {...(tab ? { "aria-selected": chosen } : { "aria-checked": chosen })}
      background={chosen ? "soft" : "tile"}
      style={[styles.chip, tab ? styles.tab : chosen && styles.ticked]}
    >
      {chosen && !tab && <Icon name="check" size={TICK} colour={colour} />}
      <Text strong colour={colour} style={styles.label}>
        {label}
      </Text>
    </Touch>
  );
}

/** A filter that is on. The whole chip takes it off. */
export function RemovableChip({
  label,
  spokenLabel,
  onRemove,
}: {
  readonly label: string;
  /** For example "Remove filter Brno, within 25 km". */
  readonly spokenLabel: string;
  readonly onRemove: () => void;
}) {
  return (
    <Touch onPress={onRemove} aria-label={spokenLabel} background="soft" style={styles.chip}>
      <Text strong colour="onsoft" style={styles.label}>
        {label}
      </Text>
      <Icon name="close" size={16} colour="onsoft" />
    </Touch>
  );
}

/** A square chip with only an icon, at the start of the strip on Market. */
export function IconChip({
  icon,
  label,
  chosen,
  shortcut,
  onPress,
}: {
  readonly icon: IconName;
  readonly label: string;
  readonly chosen: boolean;
  readonly shortcut?: string;
  readonly onPress: () => void;
}) {
  return (
    <Touch
      onPress={onPress}
      aria-label={label}
      tip={{ label, ...(shortcut && { key: shortcut }) }}
      background={chosen ? "soft" : "tile"}
      style={[styles.chip, styles.square]}
    >
      <Icon name={icon} size={22} colour={chosen ? "onsoft" : "ink"} />
    </Touch>
  );
}

/** One line that scrolls sideways. */
export function ChipStrip({ children }: { readonly children: ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.strip}
      contentContainerStyle={styles.stripContent}
    >
      {children}
    </ScrollView>
  );
}

/** Chips on as many lines as they need. */
export function ChipWrap({ children, label }: { readonly children: ReactNode; readonly label?: string }) {
  return (
    <View role="group" aria-label={label} style={styles.wrap}>
      {children}
    </View>
  );
}

export type TextTab<Name extends string> = { readonly name: Name; readonly label: string };

export function TextTabs<Name extends string>({
  tabs,
  chosen,
  onChoose,
}: {
  readonly tabs: ReadonlyArray<TextTab<Name>>;
  readonly chosen: Name;
  readonly onChoose: (name: Name) => void;
}) {
  return (
    <View role="tablist" style={styles.wrap}>
      {tabs.map(({ name, label }) => (
        <Chip key={name} tab label={label} chosen={name === chosen} onPress={() => onChoose(name)} />
      ))}
    </View>
  );
}

const PADDING = 14;
const TICK = 12;
const TICK_GAP = 2;

const styles = StyleSheet.create({
  chip: {
    minHeight: TARGET,
    maxWidth: "100%",
    borderRadius: radius.small,
    paddingVertical: 4,
    paddingHorizontal: PADDING,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  /** The tick takes its room from the padding, so that the chips after it stay where they are. */
  ticked: { gap: TICK_GAP, paddingHorizontal: PADDING - (TICK + TICK_GAP) / 2 },
  square: { width: TARGET, paddingHorizontal: 0 },
  tab: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: "auto", paddingHorizontal: 8 },
  label: { flexShrink: 1 },
  strip: { flexGrow: 0, flexShrink: 0 },
  stripContent: { gap: space.tight, paddingHorizontal: space.margin, paddingTop: 4, paddingBottom: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.tight },
});

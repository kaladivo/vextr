import { ActivityIndicator, type StyleProp, StyleSheet, type ViewStyle } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { type Colour, radius, useColours } from "./theme";
import { TARGET, Touch, type TouchProps } from "./Touch";

type Kind = "main" | "quiet" | "raised" | "ink" | "text";

const looks: Readonly<Record<Kind, { readonly background: TouchProps["background"]; readonly text: Colour }>> = {
  main: { background: "act", text: "onact" },
  quiet: { background: "tile", text: "ink" },
  raised: { background: "raised", text: "ink" },
  ink: { background: "ink", text: "page" },
  text: { background: "none", text: "ink" },
};

export type ButtonProps = {
  readonly label: string;
  readonly onPress: () => void;
  /** `main` is the one orange button of a screen. `raised` is a quiet button on a tile. `ink` is only in the desktop rail. */
  readonly kind?: Kind;
  readonly small?: boolean;
  readonly icon?: IconName;
  /** Shows a spinner before the label and ignores taps. The size stays. */
  readonly busy?: boolean;
  readonly disabled?: boolean;
  /** Red text, for removing and blocking. Never together with `main`. */
  readonly danger?: boolean;
  /** Shares a row with other buttons in equal parts. */
  readonly grow?: boolean;
  /** When the visible label is too short for a screen reader. */
  readonly spokenLabel?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
};

export function Button({
  label,
  onPress,
  kind = "main",
  small = false,
  icon,
  busy = false,
  disabled = false,
  danger = false,
  grow = false,
  spokenLabel = label,
  style,
  testID,
}: ButtonProps) {
  const colours = useColours();
  const look = looks[kind];
  const colour = danger ? "bad" : look.text;
  return (
    <Touch
      testID={testID}
      onPress={onPress}
      disabled={disabled || busy}
      dimmed={disabled}
      aria-label={spokenLabel}
      aria-busy={busy}
      background={look.background}
      style={[
        styles.button,
        small ? styles.small : kind === "text" ? styles.text : styles.large,
        grow && styles.grow,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator size={20} color={colours[colour]} />
      ) : (
        icon && <Icon name={icon} size={20} colour={colour} />
      )}
      <Text variant={small ? "body" : "offerTitle"} strong centred colour={colour} style={styles.label}>
        {label}
      </Text>
    </Touch>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  large: { minHeight: 56, borderRadius: radius.button, paddingVertical: 8, paddingHorizontal: 16 },
  small: { minHeight: TARGET, borderRadius: radius.small, paddingVertical: 6, paddingHorizontal: 14 },
  text: { minHeight: 48, borderRadius: radius.button, paddingVertical: 8, paddingHorizontal: 16 },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: "auto" },
  label: { flexShrink: 1 },
});

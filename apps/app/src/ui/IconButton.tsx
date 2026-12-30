import { StyleSheet } from "react-native";
import { Icon, type IconName } from "./Icon";
import type { Colour } from "./theme";
import { TARGET, Touch, type TouchProps } from "./Touch";

type Props = Pick<TouchProps, "disabled" | "aria-expanded" | "aria-selected" | "testID"> & {
  readonly icon: IconName;
  /** Always needed, because a picture alone says nothing to a screen reader. */
  readonly label: string;
  readonly onPress: () => void;
  readonly size?: number;
  readonly colour?: Colour;
  /** `page` stands on a photo, `tile` is a square button in a toolbar, `soft` means chosen. */
  readonly background?: "page" | "tile" | "soft";
};

export function IconButton({ icon, label, onPress, size = 24, colour, background, ...rest }: Props) {
  return (
    <Touch
      {...rest}
      onPress={onPress}
      aria-label={label}
      tip={{ label }}
      dimmed={rest.disabled === true}
      background={background ?? "none"}
      style={styles.button}
    >
      <Icon name={icon} size={size} colour={colour ?? (background === "soft" ? "onsoft" : "ink")} />
    </Touch>
  );
}

const styles = StyleSheet.create({
  button: {
    width: TARGET,
    height: TARGET,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});

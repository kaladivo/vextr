import { type ReactNode, useState } from "react";
import {
  type GestureResponderEvent,
  Platform,
  Pressable,
  type PressableProps,
  type StyleProp,
  StyleSheet,
  type ViewStyle,
} from "react-native";
import { type AnimatedStyle, createAnimatedComponent } from "react-native-reanimated";
import { type Colour, useColours } from "./theme";
import { usesMouse } from "./usesMouse";

/** The smallest size of anything that can be tapped. */
export const TARGET = Platform.OS === "android" ? 48 : 44;

const AnimatedPressable = createAnimatedComponent(Pressable);

export type TouchProps = Pick<
  PressableProps,
  | "accessibilityActions"
  | "accessibilityHint"
  | "accessibilityLiveRegion"
  | "aria-busy"
  | "aria-checked"
  | "aria-disabled"
  | "aria-expanded"
  | "aria-label"
  | "aria-selected"
  | "disabled"
  | "hitSlop"
  | "id"
  | "onAccessibilityAction"
  | "onLongPress"
  | "onPress"
  | "role"
  | "testID"
> & {
  readonly children?: ReactNode;
  readonly style?: StyleProp<AnimatedStyle<ViewStyle>>;
  /** Shown at 40 %, for a control that is disabled and says so. */
  readonly dimmed?: boolean;
  /** It changes one step under a mouse. Without it, as for a word that is a link, the whole control fades a little. */
  readonly background?: Background | undefined;
  /**
   * The address of the page it opens. In a browser it is a real link then, so that a new tab and "Copy link" work, and
   * `onPress` runs only for a plain click.
   */
  readonly href?: string | undefined;
  /** Shown beside it under a mouse and with the focus of a keyboard, for a control without a word. */
  readonly tip?: { readonly label: string; readonly key?: string } | undefined;
};

type Background = Extract<Colour, "act" | "ink" | "page" | "raised" | "soft" | "tile"> | "none";

const underMouse: Readonly<Record<Background, Colour>> = {
  act: "actOver",
  ink: "inkOver",
  page: "tile",
  raised: "raisedOver",
  soft: "soft",
  tile: "raised",
  none: "over",
};

/** A finger on the screen of a tablet would leave it behind. */
const canHover = Platform.OS !== "web" || usesMouse;

/** The browser opens a new tab or window for these. */
const opensElsewhere = ({ nativeEvent }: GestureResponderEvent) =>
  nativeEvent instanceof MouseEvent && (nativeEvent.metaKey || nativeEvent.ctrlKey || nativeEvent.shiftKey);

const webProps = ({ href, tip, role, onPress, "aria-selected": selected }: TouchProps) => ({
  ...(tip && { dataSet: { tip: tip.label, tipkey: tip.key } }),
  ...(href !== undefined && {
    href,
    ...(role !== "tab" && { "aria-selected": undefined, "aria-current": selected ? "page" : undefined }),
    onPress: (event: GestureResponderEvent) => {
      if (opensElsewhere(event)) return;
      event.preventDefault();
      onPress?.(event);
    },
  }),
});

/** Everything that can be tapped. It fades while pressed and shows the focus of a keyboard. */
export function Touch(props: TouchProps) {
  const {
    children,
    style,
    href,
    tip: _tip,
    background,
    role = href === undefined ? "button" : "link",
    disabled,
    dimmed = false,
    ...rest
  } = props;
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const colours = useColours();
  const isOver = hovered && !disabled;
  const colour = background && (isOver ? underMouse[background] : background);
  const opacity = dimmed ? 0.4 : pressed ? 0.7 : isOver && !background ? 0.88 : 1;
  return (
    <AnimatedPressable
      {...rest}
      {...(Platform.OS === "web" && webProps(props))}
      role={role}
      disabled={disabled}
      aria-disabled={rest["aria-disabled"] ?? disabled ?? false}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onHoverIn={() => setHovered(canHover)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.fade,
        colour && { backgroundColor: colour === "none" ? "transparent" : colours[colour] },
        style,
        { opacity },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  fade: { transitionProperty: ["opacity", "backgroundColor"], transitionDuration: ["80ms", "120ms"] },
});

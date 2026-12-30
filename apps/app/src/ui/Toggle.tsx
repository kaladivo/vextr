import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Icon } from "./Icon";
import { useColours } from "./theme";

// These only show a state. The row around them is the target and has the role, so they are hidden from screen readers.
type Props = { readonly on: boolean };

const smooth = { transitionDuration: 160 } as const;

export function Switch({ on }: Props) {
  const colours = useColours();
  return (
    <Animated.View
      aria-hidden
      style={[
        styles.switch,
        smooth,
        { transitionProperty: "backgroundColor", backgroundColor: colours[on ? "ink" : "ink2"] },
      ]}
    >
      <Animated.View
        style={[
          styles.knob,
          smooth,
          {
            transitionProperty: "transform",
            backgroundColor: colours.page,
            transform: [{ translateX: on ? 20 : 0 }],
          },
        ]}
      />
    </Animated.View>
  );
}

export function Radio({ on }: Props) {
  const colours = useColours();
  return (
    <View aria-hidden style={[styles.radio, { borderColor: colours[on ? "ink" : "ink2"], borderWidth: on ? 7 : 2 }]} />
  );
}

export function Checkbox({ on }: Props) {
  const colours = useColours();
  return (
    <View
      aria-hidden
      style={[
        styles.box,
        { borderColor: colours[on ? "ink" : "ink2"], backgroundColor: on ? colours.ink : "transparent" },
      ]}
    >
      {on && <Icon name="check" size={16} colour="page" />}
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { width: 50, height: 30, borderRadius: 15, padding: 3, flexShrink: 0 },
  knob: { width: 24, height: 24, borderRadius: 12 },
  radio: { width: 24, height: 24, borderRadius: 12, flexShrink: 0 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});

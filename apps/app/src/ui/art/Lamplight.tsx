import { StyleSheet } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { useMode } from "../theme";
import { LamplightImage } from "./LamplightImage";
import type { LampName } from "./lampSizes";

/** Fades in once, over 240 ms. The picture below it never scales: a narrow phone crops it, a wide one shows more. */
export function Lamplight({ name }: { readonly name: LampName }) {
  const mode = useMode();
  return (
    <Animated.View
      entering={FadeIn.duration(240).reduceMotion(ReduceMotion.Never)}
      style={styles.fill}
      pointerEvents="none"
      aria-hidden
    >
      <LamplightImage name={name} mode={mode} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ fill: { position: "absolute", inset: 0, overflow: "hidden" } });

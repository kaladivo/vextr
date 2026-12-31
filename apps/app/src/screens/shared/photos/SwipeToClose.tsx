import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useColours } from "@/ui/theme";
import { usesMouse } from "@/ui/usesMouse";

const CLOSING_DISTANCE = 90;
const CLOSING_SPEED = 900;
const BACK = { duration: 160 };

/** Photos over everything else. One finger down puts them away. */
export function SwipeToClose({
  enabled,
  onClose,
  children,
}: {
  /** Not while a photo is zoomed, because the finger moves it then. */
  readonly enabled: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const colours = useColours();
  const y = useSharedValue(0);
  const pan = usePanGesture({
    enabled: enabled && !usesMouse,
    maxPointers: 1,
    activeOffsetY: 14,
    failOffsetX: [-14, 14],
    onUpdate: ({ translationY }) => {
      y.set(Math.max(0, translationY));
    },
    onDeactivate: ({ translationY, velocityY }) => {
      if (translationY > CLOSING_DISTANCE || velocityY > CLOSING_SPEED) scheduleOnRN(onClose);
      else y.set(withTiming(0, BACK));
    },
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.page, { backgroundColor: colours.page }]}>
        <Animated.View style={[styles.fill, moved]}>{children}</Animated.View>
        <View testID="status-bar" />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, overflow: "hidden" }, fill: { flex: 1 } });

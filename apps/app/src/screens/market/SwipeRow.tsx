import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import type { ReactNode } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Icon, type IconName } from "@/ui/Icon";
import { noCallout } from "@/ui/noCallout";
import { Text } from "@/ui/Text";
import { radius, useColours } from "@/ui/theme";

type SwipeAction = {
  readonly icon: IconName;
  readonly label: string;
  readonly onSwipe: () => void;
};

/** Far enough to mean it. */
const DISTANCE = 96;
const BACK = { damping: 26, stiffness: 320 };

/** A mouse cannot swipe. It has the same actions on the page of the offer. */
const canSwipe = Platform.OS !== "web" || window.matchMedia("(hover: none)").matches;

const tap = () => {
  if (Platform.OS !== "web") void impactAsync(ImpactFeedbackStyle.Light);
};

/** A card that slides to the right for one action and to the left, out of the list, for the other. */
export function SwipeRow({
  id,
  right,
  left,
  children,
}: {
  /** Whose card it is. A list draws the next card in the same row. */
  readonly id: string;
  readonly right: SwipeAction;
  readonly left: SwipeAction;
  readonly children: ReactNode;
}) {
  const colours = useColours();
  const { width } = useWindowDimensions();
  const offset = useSharedValue(0);
  const isFar = useSharedValue(false);
  const owner = useSharedValue(id);

  const onRight = right.onSwipe;
  const onLeft = left.onSwipe;
  const pan = usePanGesture({
    activeOffsetX: [-14, 14],
    failOffsetY: [-10, 10],
    onActivate: () => owner.set(id),
    onUpdate: ({ translationX }) => {
      offset.set(translationX);
      const isNowFar = Math.abs(translationX) > DISTANCE;
      if (isNowFar && !isFar.get()) scheduleOnRN(tap);
      isFar.set(isNowFar);
    },
    onDeactivate: ({ translationX }) => {
      isFar.set(false);
      if (translationX < -DISTANCE) {
        offset.set(
          withTiming(-width, { duration: 200 }, (finished) => {
            if (!finished) return;
            scheduleOnRN(onLeft);
            // For when it comes back. Until then the card has left the list.
            offset.set(withDelay(400, withTiming(0, { duration: 0 })));
          }),
        );
        return;
      }
      offset.set(withSpring(0, BACK));
      if (translationX > DISTANCE) scheduleOnRN(onRight);
    },
  });
  const shift = useDerivedValue(() => (owner.get() === id ? offset.get() : 0));
  const card = useAnimatedStyle(() => ({ transform: [{ translateX: shift.get() }] }));
  const rightSide = useAnimatedStyle(() => ({ opacity: shift.get() > 0 ? 1 : 0 }));
  const leftSide = useAnimatedStyle(() => ({ opacity: shift.get() < 0 ? 1 : 0 }));

  if (!canSwipe) return children;
  return (
    <View style={noCallout}>
      <Animated.View aria-hidden style={[styles.behind, { backgroundColor: colours.soft }, rightSide]}>
        <Icon name={right.icon} size={24} colour="onsoft" />
        <Text strong colour="onsoft">
          {right.label}
        </Text>
      </Animated.View>
      <Animated.View aria-hidden style={[styles.behind, styles.end, { backgroundColor: colours.raised }, leftSide]}>
        <Text strong>{left.label}</Text>
        <Icon name={left.icon} size={24} />
      </Animated.View>
      <GestureDetector gesture={pan} touchAction="pan-y">
        <Animated.View style={[styles.card, { backgroundColor: colours.page }, card]}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  behind: {
    position: "absolute",
    inset: 0,
    borderRadius: radius.card,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
  },
  // With a ground of its own, because a pressed card is see-through.
  card: { borderRadius: radius.card },
  end: { justifyContent: "flex-end" },
});

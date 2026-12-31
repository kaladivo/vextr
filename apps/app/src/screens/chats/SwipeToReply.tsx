import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Icon } from "@/ui/Icon";
import { noCallout } from "@/ui/noCallout";

const ENOUGH = 48;
const FURTHEST = 72;
const BACK = { duration: 160, easing: Easing.out(Easing.quad) };

const tap = () => {
  if (Platform.OS !== "web") void impactAsync(ImpactFeedbackStyle.Light);
};

/** Pulling a message to the right answers it. Long press has the same action for everyone else. */
export function SwipeToReply({ onReply, children }: { readonly onReply: () => void; readonly children: ReactNode }) {
  const pulled = useSharedValue(0);
  const wasEnough = useSharedValue(false);
  const pan = usePanGesture({
    activeOffsetX: 16,
    failOffsetX: -12,
    failOffsetY: [-12, 12],
    onUpdate: ({ translationX }) => {
      const distance = Math.min(FURTHEST, Math.max(0, translationX));
      pulled.set(distance);
      const isEnough = distance >= ENOUGH;
      if (isEnough && !wasEnough.get()) scheduleOnRN(tap);
      wasEnough.set(isEnough);
    },
    onDeactivate: () => {
      if (wasEnough.get()) scheduleOnRN(onReply);
    },
    onFinalize: () => {
      wasEnough.set(false);
      pulled.set(withTiming(0, BACK));
    },
  });
  const messageStyle = useAnimatedStyle(() => ({ transform: [{ translateX: pulled.get() }] }));
  const iconStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, pulled.get() / ENOUGH) }));
  return (
    <GestureDetector gesture={pan} touchAction="pan-y">
      <View>
        <Animated.View style={[styles.icon, iconStyle]} pointerEvents="none" aria-hidden>
          <Icon name="reply" size={22} colour="ink2" />
        </Animated.View>
        <Animated.View style={[noCallout, messageStyle]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  icon: { position: "absolute", left: 8, top: 0, bottom: 0, justifyContent: "center" },
});

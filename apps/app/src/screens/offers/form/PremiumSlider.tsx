import { AndroidHaptics, performAndroidHapticsAsync, selectionAsync } from "expo-haptics";
import { useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler";
import Animated, { clamp, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useColours } from "@/ui/theme";
import { TARGET } from "@/ui/Touch";

/** Further away than this can only be typed. */
const END = 15;
const STEP = 0.5;
const THUMB = 28;
const SETTLE = { duration: 140 };

const near = (value: number) => {
  "worklet";
  return Math.round(clamp(value, -END, END) / STEP) * STEP;
};

const tick = () => {
  if (Platform.OS === "ios") void selectionAsync();
  if (Platform.OS === "android") void performAndroidHapticsAsync(AndroidHaptics.Segment_Tick);
};

/** Percent below and above the market, with a mark at the market rate in the middle. */
export function PremiumSlider({
  value,
  onChange,
  label,
  spokenValue,
}: {
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly label: string;
  /** The result in words. */
  readonly spokenValue: string;
}) {
  const colours = useColours();
  const [width, setWidth] = useState(0);
  const place = useSharedValue(clamp(value, -END, END));
  const start = useSharedValue(0);
  const isDragged = useSharedValue(false);
  const sent = useSharedValue(value);
  const room = Math.max(1, width - THUMB);

  useEffect(() => {
    if (!isDragged.get()) place.set(withTiming(clamp(value, -END, END), SETTLE));
  }, [value, isDragged, place]);

  const send = (next: number) => {
    if (Number.isInteger(next)) tick();
    onChange(next);
  };
  const moveTo = (wanted: number) => {
    "worklet";
    const next = near(wanted);
    if (next === sent.get()) return;
    sent.set(next);
    scheduleOnRN(send, next);
  };
  const pan = usePanGesture({
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onActivate: () => {
      isDragged.set(true);
      start.set(place.get());
      sent.set(near(place.get()));
    },
    onUpdate: ({ translationX }) => {
      const next = clamp(start.get() + (translationX / room) * 2 * END, -END, END);
      place.set(next);
      moveTo(next);
    },
    onDeactivate: () => {
      isDragged.set(false);
      place.set(withTiming(near(place.get()), SETTLE));
    },
  });
  const tap = useTapGesture({
    onActivate: ({ x }) => {
      const next = near(((x - THUMB / 2) / room) * 2 * END - END);
      place.set(withTiming(next, SETTLE));
      sent.set(value);
      moveTo(next);
    },
  });
  const gesture = useSimultaneousGestures(pan, tap);

  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: ((place.get() + END) / (2 * END)) * room }],
  }));
  const middle = THUMB / 2 + room / 2;
  const part = useAnimatedStyle(() => {
    const length = (Math.abs(place.get()) / (2 * END)) * room;
    return { width: length, left: place.get() < 0 ? middle - length : middle };
  });

  const step = (by: number) => onChange(clamp(value + by, -END, END));
  const keys: Readonly<Record<string, () => void>> = {
    ArrowLeft: () => step(-1),
    ArrowDown: () => step(-1),
    ArrowRight: () => step(1),
    ArrowUp: () => step(1),
    PageDown: () => step(-5),
    PageUp: () => step(5),
    Home: () => onChange(0),
  };
  return (
    <GestureDetector gesture={gesture} touchAction="pan-y">
      <View
        role="slider"
        accessible
        tabIndex={0}
        aria-label={label}
        aria-valuemin={-END}
        aria-valuemax={END}
        aria-valuenow={value}
        aria-valuetext={spokenValue}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === "increment" ? 1 : -1)}
        onKeyDown={(event) => {
          const act = keys[event.nativeEvent.key];
          if (!act) return;
          event.preventDefault();
          act();
        }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={styles.slider}
      >
        <View style={[styles.track, { backgroundColor: colours.raised }]} />
        <Animated.View style={[styles.part, { backgroundColor: colours.ink }, part]} />
        <View style={[styles.market, { backgroundColor: colours.ink2 }]} />
        {width > 0 && <Animated.View style={[styles.thumb, { backgroundColor: colours.ink }, thumb]} />}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  slider: { height: TARGET, justifyContent: "center", borderRadius: 14 },
  track: { height: 4, borderRadius: 2 },
  part: { position: "absolute", top: TARGET / 2 - 2, height: 4 },
  market: { position: "absolute", left: "50%", marginLeft: -1, top: TARGET / 2 - 8, width: 2, height: 16 },
  thumb: { position: "absolute", left: 0, width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
});

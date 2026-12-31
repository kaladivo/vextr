import { Image } from "expo-image";
import { type ReactNode, useState } from "react";
import { StyleSheet } from "react-native";
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, { clamp, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { noCallout } from "@/ui/noCallout";
import { radius } from "@/ui/theme";

const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;
const SETTLE = { damping: 30, stiffness: 300 };

/** A picture that fits its box. Two fingers or a double tap look closer, one finger moves it then. */
export function ZoomablePhoto({
  uri,
  blurhash,
  label,
  width,
  height,
  onZoom,
}: {
  readonly uri: string | null;
  readonly blurhash: string | null;
  readonly label: string;
  readonly width: number;
  readonly height: number;
  /** Paging has to stop while the picture is larger than its box. */
  readonly onZoom: (isZoomed: boolean) => void;
}): ReactNode {
  const [isZoomed, setIsZoomed] = useState(false);
  const zoom = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const start = useSharedValue({ zoom: 1, x: 0, y: 0 });

  const tell = (next: boolean) => {
    setIsZoomed(next);
    onZoom(next);
  };
  const remember = () => {
    "worklet";
    start.set({ zoom: zoom.get(), x: x.get(), y: y.get() });
  };
  const settle = (wanted: number, atX: number, atY: number) => {
    "worklet";
    const next = clamp(wanted, 1, MAX_ZOOM);
    const [roomX, roomY] = [((next - 1) * width) / 2, ((next - 1) * height) / 2];
    zoom.set(withSpring(next, SETTLE));
    x.set(withSpring(clamp(atX, -roomX, roomX), SETTLE));
    y.set(withSpring(clamp(atY, -roomY, roomY), SETTLE));
    scheduleOnRN(tell, next > 1);
  };

  const pinch = usePinchGesture({
    onActivate: remember,
    onUpdate: ({ scale, focalX, focalY }) => {
      const from = start.get();
      zoom.set(clamp(from.zoom * scale, 0.7, MAX_ZOOM * 1.2));
      // The point between the fingers stays where it is.
      x.set(from.x + (focalX - width / 2 - from.x) * (1 - scale));
      y.set(from.y + (focalY - height / 2 - from.y) * (1 - scale));
    },
    onDeactivate: () => settle(zoom.get(), x.get(), y.get()),
  });
  const pan = usePanGesture({
    enabled: isZoomed,
    onActivate: remember,
    onUpdate: ({ translationX, translationY }) => {
      x.set(start.get().x + translationX);
      y.set(start.get().y + translationY);
    },
    onDeactivate: () => settle(zoom.get(), x.get(), y.get()),
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: (event) => {
      if (zoom.get() > 1.05) return settle(1, 0, 0);
      const closer = 1 - DOUBLE_TAP_ZOOM;
      settle(DOUBLE_TAP_ZOOM, (event.x - width / 2) * closer, (event.y - height / 2) * closer);
    },
  });
  const gesture = useCompetingGestures(useSimultaneousGestures(pinch, pan), doubleTap);
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: zoom.get() }],
  }));

  return (
    <GestureDetector gesture={gesture} touchAction={isZoomed ? "none" : "pan-x"}>
      <Animated.View role="img" aria-label={label} style={[styles.photo, { width, height }, moved]}>
        <Image
          cachePolicy="memory"
          source={uri === null ? null : { uri }}
          placeholder={blurhash === null ? null : { blurhash }}
          placeholderContentFit="cover"
          contentFit="contain"
          transition={160}
          style={[StyleSheet.absoluteFill, noCallout]}
        />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ photo: { borderRadius: radius.art, overflow: "hidden" } });

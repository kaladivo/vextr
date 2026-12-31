import { impactAsync, ImpactFeedbackStyle } from "expo-haptics";
import { useEffect, useRef } from "react";
import { ActivityIndicator, Platform, StyleSheet, View, type ViewInstance } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useI18n } from "@/i18n";
import type { DraftPhoto } from "@/model";
import { Icon } from "@/ui/Icon";
import { noCallout } from "@/ui/noCallout";
import { Photo } from "@/ui/Photo";
import { Text } from "@/ui/Text";
import { radius, useColours } from "@/ui/theme";
import { Touch } from "@/ui/Touch";
import { usesMouse } from "@/ui/usesMouse";

const MOVE = { duration: 180 };

type Place = { readonly x: number; readonly y: number };

/** One photo of a draft. It can be dragged to another place, after a long press where the finger also scrolls. */
export function PhotoTile({
  photo: { uri, state },
  index,
  total,
  size,
  place,
  isDragged,
  onDrag,
  onDrop,
  onMove,
  onRemove,
  onRetry,
}: {
  readonly photo: DraftPhoto;
  readonly index: number;
  readonly total: number;
  readonly size: number;
  readonly place: Place;
  readonly isDragged: boolean;
  /** Where its corner is now. */
  readonly onDrag: (x: number, y: number) => void;
  readonly onDrop: () => void;
  /** Without dragging, for the keyboard and for screen readers. */
  readonly onMove: (to: number) => void;
  readonly onRemove: () => void;
  readonly onRetry: () => void;
}) {
  const { t } = useI18n();
  const colours = useColours();
  const x = useSharedValue(place.x);
  const y = useSharedValue(place.y);
  const lift = useSharedValue(0);
  const start = useSharedValue(place);
  const tile = useRef<ViewInstance>(null);

  useEffect(() => {
    if (isDragged) return;
    x.set(withTiming(place.x, MOVE));
    y.set(withTiming(place.y, MOVE));
  }, [isDragged, place.x, place.y, x, y]);

  // The page scrolls under a finger, but not under one that holds a photo.
  useEffect(() => {
    const element: unknown = tile.current;
    if (Platform.OS !== "web" || !(element instanceof HTMLElement)) return;
    const stay = (event: TouchEvent) => {
      if (lift.get() > 0) event.preventDefault();
    };
    element.addEventListener("touchmove", stay, { passive: false });
    return () => element.removeEventListener("touchmove", stay);
  }, [lift]);

  const pickUp = () => {
    if (Platform.OS !== "web") void impactAsync(ImpactFeedbackStyle.Medium);
    onDrag(place.x, place.y);
  };
  const pan = usePanGesture({
    minDistance: usesMouse ? 6 : undefined,
    activateAfterLongPress: usesMouse ? undefined : 260,
    onActivate: () => {
      start.set({ x: x.get(), y: y.get() });
      lift.set(withTiming(1, MOVE));
      scheduleOnRN(pickUp);
    },
    onUpdate: ({ translationX, translationY }) => {
      x.set(start.get().x + translationX);
      y.set(start.get().y + translationY);
      scheduleOnRN(onDrag, x.get(), y.get());
    },
    onFinalize: () => {
      if (lift.get() === 0) return;
      lift.set(withTiming(0, MOVE));
      scheduleOnRN(onDrop);
    },
  });
  const moved = useAnimatedStyle(() => ({
    zIndex: lift.get() > 0 ? 1 : 0,
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: 1 + lift.get() * 0.05 }],
  }));
  const label = t("offerDetail.photoA11y", { index: index + 1, total });

  return (
    <Animated.View style={[styles.tile, { width: size, height: size }, moved]}>
      <GestureDetector gesture={pan} touchAction="pan-y">
        <View
          ref={tile}
          accessible
          tabIndex={0}
          role="img"
          aria-label={label}
          accessibilityActions={[
            { name: "earlier", label: t("newOffer.details.moveEarlierA11y") },
            { name: "later", label: t("newOffer.details.moveLaterA11y") },
          ]}
          onAccessibilityAction={({ nativeEvent }) => onMove(index + (nativeEvent.actionName === "earlier" ? -1 : 1))}
          onKeyDown={(event) => {
            const { key, altKey } = event.nativeEvent;
            const by = { ArrowLeft: -1, ArrowRight: 1 }[key];
            if (!altKey || by === undefined) return;
            event.preventDefault();
            onMove(index + by);
          }}
          style={styles.photo}
        >
          <Photo source={{ uri }} style={[styles.picture, noCallout]} />
        </View>
      </GestureDetector>
      {state === "uploading" && (
        <View style={[styles.state, { backgroundColor: colours.page }]} pointerEvents="none">
          <ActivityIndicator size={16} color={colours.ink} />
        </View>
      )}
      {index === 0 && state === "ready" && (
        <View style={[styles.state, { backgroundColor: colours.page }]} pointerEvents="none">
          <Text variant="meta" strong cap={1.3}>
            1
          </Text>
        </View>
      )}
      {state === "failed" && (
        <Touch
          aria-label={`${t("common.actions.retry")}, ${label}`}
          onPress={onRetry}
          style={[styles.failed, { backgroundColor: colours.page }]}
        >
          <Icon name="retry" size={18} colour="bad" />
          <Text variant="meta" strong colour="bad" style={styles.retry}>
            {t("common.actions.retry")}
          </Text>
        </Touch>
      )}
      <Touch aria-label={`${t("common.a11y.removePhoto")}, ${label}`} onPress={onRemove} style={styles.remove}>
        <View style={[styles.cross, { backgroundColor: colours.page }]}>
          <Icon name="close" size={16} />
        </View>
      </Touch>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tile: { position: "absolute", left: 0, top: 0 },
  photo: { flex: 1, borderRadius: radius.card, overflow: "hidden", cursor: "pointer" },
  // Otherwise a browser drags the picture itself.
  picture: { position: "absolute", inset: 0, pointerEvents: "none" },
  state: {
    position: "absolute",
    left: 8,
    bottom: 8,
    minWidth: 24,
    height: 24,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  failed: {
    position: "absolute",
    left: 6,
    right: 6,
    bottom: 6,
    minHeight: 44,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 6,
  },
  retry: { flexShrink: 1 },
  remove: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  cross: { width: 28, height: 28, borderRadius: 10, alignItems: "center", justifyContent: "center" },
});

import { useState } from "react";
import { type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Icon } from "./Icon";
import { Text } from "./Text";
import { useColours, useRoom } from "./theme";
import { Touch } from "./Touch";

/** Padding at the end of the list under the button, so that nothing stays covered. */
export const NEW_OFFER_ROOM = 88;

const RING = 4;

/**
 * Floats over the bottom right of the market. Its two shapes stand on each other and only their opacity changes. With
 * large text it is always the circle. Next to the rail there is none, because the rail has the button.
 */
export function NewOfferButton({
  label,
  small,
  onPress,
}: {
  readonly label: string;
  /** From useNewOfferSize. A circle covers less of the cards. */
  readonly small: boolean;
  readonly onPress: () => void;
}) {
  const colours = useColours();
  const { hasRail, isNarrow } = useRoom();
  const isRound = small || isNarrow;
  const shape = (isShown: boolean) => ({
    backgroundColor: colours.page,
    opacity: isShown ? 1 : 0,
    transitionProperty: "opacity" as const,
    transitionDuration: 180,
  });
  if (hasRail) return null;
  return (
    <View style={styles.place} pointerEvents="box-none">
      <Touch onPress={onPress} aria-label={label} style={styles.target}>
        {!isNarrow && (
          <Animated.View style={[styles.ring, shape(!isRound)]}>
            <View style={[styles.pill, { backgroundColor: colours.act }]}>
              <Icon name="plus" size={22} colour="onact" />
              <Text variant="large" strong colour="onact" numberOfLines={1}>
                {label}
              </Text>
            </View>
          </Animated.View>
        )}
        <Animated.View style={[styles.ring, styles.roundRing, !isNarrow && styles.over, shape(isRound)]}>
          <View style={[styles.circle, { backgroundColor: colours.act }]}>
            <Icon name="plus" size={22} colour="onact" />
          </View>
        </Animated.View>
      </Touch>
    </View>
  );
}

const NOTICEABLE = 8;

/** The button is small when the list goes on below it. Its props belong to the list. */
export const useNewOfferSize = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [height, setHeight] = useState(0);
  const [content, setContent] = useState(0);
  return {
    isSmall: isScrolled || content > height,
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
      setIsScrolled(nativeEvent.contentOffset.y > NOTICEABLE),
    onLayout: ({ nativeEvent }: LayoutChangeEvent) => setHeight(nativeEvent.layout.height),
    onContentSizeChange: (_: number, next: number) => setContent(next),
  };
};

const styles = StyleSheet.create({
  place: { position: "absolute", right: 16 - RING, bottom: 12 - RING },
  target: { alignItems: "flex-end", justifyContent: "flex-end" },
  // A view of its own, because the background of a view shines through at the edge of its border.
  ring: { padding: RING, borderRadius: 18 + RING },
  roundRing: { borderRadius: 28 + RING },
  pill: {
    minHeight: 52,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingLeft: 14,
    paddingRight: 18,
  },
  circle: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  over: { position: "absolute", right: 0, bottom: 0 },
});

import { useState } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, StyleSheet, View } from "react-native";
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
  /** Away from the top of the list, from useIsScrolled. A circle covers less of the cards. */
  readonly small: boolean;
  readonly onPress: () => void;
}) {
  const colours = useColours();
  const { hasRail, isNarrow } = useRoom();
  const isRound = small || isNarrow;
  const shape = (isShown: boolean) => ({
    backgroundColor: colours.act,
    borderColor: colours.page,
    opacity: isShown ? 1 : 0,
    transitionProperty: "opacity" as const,
    transitionDuration: 180,
  });
  if (hasRail) return null;
  return (
    <View style={styles.place} pointerEvents="box-none">
      <Touch onPress={onPress} aria-label={label} style={styles.target}>
        {!isNarrow && (
          <Animated.View style={[styles.shape, styles.pill, shape(!isRound)]}>
            <Icon name="plus" size={22} colour="onact" />
            <Text variant="large" strong colour="onact" numberOfLines={1}>
              {label}
            </Text>
          </Animated.View>
        )}
        <Animated.View style={[styles.shape, styles.circle, !isNarrow && styles.over, shape(isRound)]}>
          <Icon name="plus" size={22} colour="onact" />
        </Animated.View>
      </Touch>
    </View>
  );
}

const NOTICEABLE = 8;

export const useIsScrolled = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
    setIsScrolled(nativeEvent.contentOffset.y > NOTICEABLE);
  return { isScrolled, onScroll };
};

const styles = StyleSheet.create({
  place: { position: "absolute", right: 16 - RING, bottom: 12 - RING },
  target: { alignItems: "flex-end", justifyContent: "flex-end" },
  shape: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderWidth: RING },
  pill: { minHeight: 52 + RING * 2, borderRadius: 18 + RING, gap: 8, paddingLeft: 14, paddingRight: 18 },
  circle: { width: 56 + RING * 2, height: 56 + RING * 2, borderRadius: 28 + RING },
  over: { position: "absolute", right: 0, bottom: 0 },
});

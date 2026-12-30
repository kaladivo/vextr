import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useEffect, useRef } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { Drawing } from "../art/Drawing";
import type { Picture } from "../art/shapes";
import type { PhotoSource } from "../Photo";
import { Text } from "../Text";
import { useMode } from "../theme";
import { type Inks, inksOf, layersOf, leafInks } from "./layers";
import type { Look } from "./look";
import type { Ink } from "./wardrobe";

/** `none` when they did not show a photo. The paper head stays then. */
export type RevealPhoto = PhotoSource | "none";

type Props = {
  readonly look: Look;
  /** Height in points. The leaves need half of it as room on both sides. */
  readonly size: number;
  /** Their leaf: they asked. */
  readonly theirs: boolean;
  /** Your leaf: their details are on this device. */
  readonly yours: boolean;
  readonly photo?: RevealPhoto;
  /** Shows the state without moving, when it is not new. */
  readonly startsOpen?: boolean;
};

const ONE_OPEN = 24;
const BOTH_OPEN = 25;
const GRID = 48;
/** The leaves run down to 120, so that no edge shows when they open. */
const LEAF_GRID = 120;
const HINGE = 50;

const opening = { duration: 420, dampingRatio: 0.75 };
const closing = { duration: 200, easing: Easing.out(Easing.quad) };
const CROSS_FADE = 160;
const PHOTO_DELAY = 80;
const PHOTO_FADE = 220;

const lightTap = () => {
  if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};

/** Turns by springing open, or closes quietly. Without motion the leaf fades over to its new place. */
const useLeaf = (degrees: number, startsOpen: boolean) => {
  const isStill = useReducedMotion();
  const angle = useSharedValue(startsOpen ? degrees : 0);
  const opacity = useSharedValue(1);
  const last = useRef(startsOpen ? degrees : 0);

  useEffect(() => {
    if (last.current === degrees) return;
    const isOpening = degrees > last.current;
    last.current = degrees;
    if (isStill) {
      angle.set(degrees);
      opacity.set(0);
      opacity.set(withTiming(1, { duration: CROSS_FADE }));
    } else {
      angle.set(isOpening ? withSpring(degrees, opening) : withTiming(degrees, closing));
    }
  }, [angle, degrees, isStill, opacity]);

  return { angle, opacity };
};

function Leaf({
  size,
  picture,
  inks,
  direction,
  leaf,
}: {
  readonly size: number;
  readonly picture: Picture<Ink>;
  readonly inks: Inks;
  readonly direction: 1 | -1;
  readonly leaf: { readonly angle: SharedValue<number>; readonly opacity: SharedValue<number> };
}) {
  const height = (size * LEAF_GRID) / GRID;
  const style = useAnimatedStyle(() => ({
    opacity: leaf.opacity.get(),
    transform: [{ rotate: `${direction * leaf.angle.get()}deg` }],
  }));
  return (
    <Animated.View
      renderToHardwareTextureAndroid
      style={[
        styles.layer,
        { width: size, height, transformOrigin: ["50%", `${(HINGE / LEAF_GRID) * 100}%`, 0] },
        style,
      ]}
    >
      <Svg width={size} height={height} viewBox={`0 0 ${GRID} ${LEAF_GRID}`}>
        <Drawing picture={picture} inks={inks} />
      </Svg>
    </Animated.View>
  );
}

/** The large person whose coat opens. Every layer is a still drawing in a view of its own, and only the views move. */
export function RevealPerson({ look, size, theirs, yours, photo = "none", startsOpen = false }: Props) {
  const mode = useMode();
  const inks = inksOf(look, mode);
  const layers = layersOf(look, { open: true });
  const isStill = useReducedMotion();

  const both = theirs && yours;
  const left = useLeaf(theirs ? (both ? BOTH_OPEN : ONE_OPEN) : 0, startsOpen);
  const right = useLeaf(yours ? BOTH_OPEN : 0, startsOpen);

  const showsPhoto = yours && photo !== "none";
  const shown = useSharedValue(startsOpen && showsPhoto ? 1 : 0);
  useEffect(() => {
    if (startsOpen) return;
    const fade = withTiming(showsPhoto ? 1 : 0, { duration: isStill ? CROSS_FADE : PHOTO_FADE }, (finished) => {
      if (finished && showsPhoto) scheduleOnRN(lightTap);
    });
    shown.set(showsPhoto && !isStill ? withDelay(PHOTO_DELAY, fade) : fade);
  }, [isStill, showsPhoto, shown, startsOpen]);

  const headStyle = useAnimatedStyle(() => ({ opacity: 1 - shown.get() }));
  const photoStyle = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: isStill ? 1 : 0.92 + 0.08 * shown.get() }],
  }));

  const unit = size / GRID;
  const layer = (picture: Picture<Ink>) => (
    <Svg width={size} height={size} viewBox={`0 0 ${GRID} ${GRID}`}>
      <Drawing picture={picture} inks={inks} />
    </Svg>
  );

  return (
    <View style={{ width: size, height: size }} aria-hidden>
      <Animated.View style={[styles.layer, headStyle]}>{layer(layers.hairBehind)}</Animated.View>
      <View style={styles.layer}>{layer([...layers.hood, ...layers.neck])}</View>
      <Animated.View style={[styles.layer, headStyle]}>{layer(layers.head)}</Animated.View>
      {photo !== "none" && (
        <Animated.View
          style={[
            styles.photo,
            {
              left: 8.5 * unit,
              top: 2 * unit,
              width: 31 * unit,
              height: GRID * unit,
              borderTopLeftRadius: 15.5 * unit,
              borderTopRightRadius: 15.5 * unit,
            },
            photoStyle,
          ]}
        >
          <Image
            source={photo.uri === null ? null : { uri: photo.uri }}
            placeholder={photo.blurhash ? { blurhash: photo.blurhash } : null}
            contentFit="cover"
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}
      <Leaf size={size} picture={layers.left} inks={leafInks(inks, "left")} direction={-1} leaf={left} />
      <Leaf size={size} picture={layers.right} inks={leafInks(inks, "right")} direction={1} leaf={right} />
    </View>
  );
}

const LOW = 130;

/** The person with words at both sides: "They asked" and "Your turn". */
export function RevealTurns({
  theirTurn,
  yourTurn,
  ...person
}: Props & { readonly theirTurn: string; readonly yourTurn: string }) {
  // In a low picture the button that closes the sheet is where the words were.
  const low = person.size < LOW && styles.low;
  return (
    <View style={styles.turns}>
      <Text variant="meta" strong cap={1.2} style={[styles.turn, low]}>
        {theirTurn}
      </Text>
      <RevealPerson {...person} />
      <Text variant="meta" strong cap={1.2} style={[styles.turn, styles.yourTurn, low]}>
        {yourTurn}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  turns: { width: "100%", flexDirection: "row", justifyContent: "center" },
  // The leaves open over these boxes, so the words stand at their outer edges and above the shoulders.
  turn: { flex: 1, alignSelf: "center", marginTop: -20, marginLeft: 14, marginRight: -30, zIndex: 1 },
  low: { marginTop: 32 },
  yourTurn: { textAlign: "right", marginLeft: -30, marginRight: 14 },
  layer: { position: "absolute", left: 0, top: 0 },
  photo: { position: "absolute", overflow: "hidden" },
});

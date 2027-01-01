import { type ReactNode, useEffect, useState } from "react";
import { type LayoutChangeEvent, Platform, StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { space, useColours } from "../theme";

/** Below this the messages have too little room, and the strip takes the place of the block. */
const ROOM_FOR_MESSAGES = 240;
const GAP = 10;
const DURATION = 200;
const isWeb = Platform.OS === "web";

const useHeight = () => {
  const [height, setHeight] = useState(0);
  return [height, (event: LayoutChangeEvent) => setHeight(event.nativeEvent.layout.height)] as const;
};

/**
 * The messages with the trade over them. The block folds into the strip while you type or read older messages, and it
 * never comes when it would leave too little room. Only position and opacity move, so the list below never lays itself out again.
 */
export function TradeDock({
  block,
  strip,
  folded,
  children,
}: {
  readonly block: ReactNode;
  readonly strip: ReactNode;
  readonly folded: boolean;
  /**
   * The list of messages. It keeps `paddingTop` free at the top. Of that, `gap` is empty while the strip is there. What is
   * pinned comes first in what it scrolls.
   */
  readonly children: (paddingTop: number, gap: number, pinned: ReactNode) => ReactNode;
}) {
  const [room, onRoom] = useHeight();
  const [blockHeight, onBlock] = useHeight();
  const [stripHeight, onStrip] = useHeight();
  const isStill = useReducedMotion();

  const isMeasured = room > 0 && blockHeight > 0;
  const fits = room - blockHeight >= ROOM_FOR_MESSAGES;
  const showsStrip = isMeasured && (folded || !fits);
  const [moves, setMoves] = useState(false);
  // The trade is in its place when the chat opens, and moves only later.
  useEffect(() => {
    if (!isMeasured) return;
    const timer = setTimeout(() => setMoves(true), DURATION);
    return () => clearTimeout(timer);
  }, [isMeasured]);
  const duration = moves ? DURATION : 0;
  const shift = isStill ? 0 : -24;
  const paddingTop = (fits ? blockHeight : stripHeight) + GAP;
  const layers = (
    <>
      <Layer shown={isMeasured && !showsStrip} shift={shift} duration={duration} onLayout={onBlock}>
        {block}
      </Layer>
      <Layer shown={showsStrip} shift={shift} duration={duration} onLayout={onStrip} keepsFocus>
        {strip}
      </Layer>
    </>
  );

  return (
    <View style={styles.fill} onLayout={onRoom}>
      {children(
        paddingTop,
        fits ? blockHeight - stripHeight : 0,
        isWeb && (
          <View style={[pinned, { height: room, marginTop: -paddingTop, marginBottom: paddingTop - room }]}>{layers}</View>
        ),
      )}
      {!isWeb && layers}
    </View>
  );
}

function Layer({
  shown,
  shift,
  duration,
  keepsFocus = false,
  onLayout,
  children,
}: {
  readonly shown: boolean;
  readonly shift: number;
  readonly duration: number;
  readonly keepsFocus?: boolean;
  readonly onLayout: (event: LayoutChangeEvent) => void;
  readonly children: ReactNode;
}) {
  const colours = useColours();
  return (
    <View
      onLayout={onLayout}
      {...(keepsFocus && isWeb && keepFocus)}
      pointerEvents={shown ? "box-none" : "none"}
      aria-hidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      style={[styles.layer, isWeb && webVisibility(shown, duration)]}
    >
      <Animated.View
        style={{
          paddingBottom: space.seam,
          backgroundColor: colours.page,
          opacity: shown ? 1 : 0,
          transform: [{ translateY: shown ? 0 : shift }],
          transitionProperty: ["opacity", "transform"],
          transitionDuration: duration,
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

// A press would take the focus from the message, and the strip would be gone before the press ends.
const keepFocus = { onMouseDown: (event: Event) => event.preventDefault() } as object;

// Buttons that cannot be seen must not get the focus of the keyboard. The change waits for the end of the movement.
const webVisibility = (shown: boolean, duration: number) =>
  ({
    visibility: shown ? "visible" : "hidden",
    transitionProperty: "visibility",
    transitionDuration: `${duration}ms`,
  }) as object;

// A finger or a wheel over the trade scrolls the messages only when the trade is inside of what scrolls. This box covers
// all messages, so only the layers in it can be touched.
const pinned = {
  position: "sticky",
  top: 0,
  zIndex: 1,
  marginHorizontal: -space.margin,
  overflow: "hidden",
  pointerEvents: "none",
} as object;

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: "hidden" },
  layer: { position: "absolute", top: 0, left: 0, right: 0 },
});

import { type ReactNode, useState } from "react";
import { type LayoutChangeEvent, Platform, StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useColours } from "../theme";

/** Below this the messages have too little room, and the strip takes the place of the block. */
const ROOM_FOR_MESSAGES = 280;
/** The messages end a little below the trade, so that a bubble never sticks to it. */
const EDGE = 6;
const GAP = 6;
const DURATION = 200;

const useHeight = () => {
  const [height, setHeight] = useState(0);
  return [height, (event: LayoutChangeEvent) => setHeight(event.nativeEvent.layout.height)] as const;
};

/**
 * The messages with the trade over them. The block folds into the strip while you type or scroll, and it never comes
 * when it would leave too little room. Only position and opacity move, so the list below never lays itself out again.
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
  /** The list of messages. It keeps this much free at the top. */
  readonly children: (paddingTop: number) => ReactNode;
}) {
  const [room, onRoom] = useHeight();
  const [blockHeight, onBlock] = useHeight();
  const [stripHeight, onStrip] = useHeight();
  const isStill = useReducedMotion();

  const isMeasured = room > 0 && blockHeight > 0;
  const fits = room - blockHeight >= ROOM_FOR_MESSAGES;
  const showsStrip = isMeasured && (folded || !fits);
  const shift = isStill ? 0 : -24;

  return (
    <View style={styles.fill} onLayout={onRoom}>
      {children((fits ? blockHeight : stripHeight) + GAP)}
      <Layer shown={isMeasured && !showsStrip} shift={shift} onLayout={onBlock}>
        {block}
      </Layer>
      <Layer shown={showsStrip} shift={shift} onLayout={onStrip} keepsFocus>
        {strip}
      </Layer>
    </View>
  );
}

function Layer({
  shown,
  shift,
  keepsFocus = false,
  onLayout,
  children,
}: {
  readonly shown: boolean;
  readonly shift: number;
  readonly keepsFocus?: boolean;
  readonly onLayout: (event: LayoutChangeEvent) => void;
  readonly children: ReactNode;
}) {
  const colours = useColours();
  return (
    <View
      onLayout={onLayout}
      {...(keepsFocus && Platform.OS === "web" && keepFocus)}
      pointerEvents={shown ? "box-none" : "none"}
      aria-hidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      style={[styles.layer, Platform.OS === "web" && (shown ? webShown : webHidden)]}
    >
      <Animated.View
        style={{
          paddingBottom: children ? EDGE : 0,
          backgroundColor: colours.page,
          opacity: shown ? 1 : 0,
          transform: [{ translateY: shown ? 0 : shift }],
          transitionProperty: ["opacity", "transform"],
          transitionDuration: DURATION,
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
const webShown = {
  visibility: "visible",
  transitionProperty: "visibility",
  transitionDuration: `${DURATION}ms`,
} as object;
const webHidden = { ...webShown, visibility: "hidden" } as object;

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: "hidden" },
  layer: { position: "absolute", top: 0, left: 0, right: 0 },
});

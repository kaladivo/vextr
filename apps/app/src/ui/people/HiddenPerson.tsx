import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { G } from "react-native-svg";
import { Drawing } from "../art/Drawing";
import { useMode } from "../theme";
import { ghostInks, inksOf, layersOf, leafInks, tileOf } from "./layers";
import type { Look } from "./look";

type BustProps = {
  readonly look: Look;
  /** Someone who is not here yet, drawn without colours. */
  readonly ghost?: boolean;
  /** Degrees of their leaf and of yours. For a picture that stands still. */
  readonly open?: readonly [left: number, right: number];
};

/** The whole person on a 48 x 48 grid, for use inside an Svg. */
export function Bust({ look, ghost = false, open }: BustProps) {
  const mode = useMode();
  const layers = layersOf(look, { open: open !== undefined });
  const inks = ghost ? ghostInks(mode) : inksOf(look, mode);
  const [left, right] = open ?? [0, 0];
  return (
    <>
      <Drawing picture={[...layers.hood, ...layers.hairBehind, ...layers.neck, ...layers.head]} inks={inks} />
      <G transform={`rotate(${-left} 24 50)`}>
        <Drawing picture={layers.left} inks={leafInks(inks, "left")} />
      </G>
      <G transform={`rotate(${right} 24 50)`}>
        <Drawing picture={layers.right} inks={leafInks(inks, "right")} />
      </G>
    </>
  );
}

/** A square tile, for cards, lists and headers. 32 is the smallest size. The text next to it says who it is. */
export function HiddenAvatar({ look, size = 44 }: { readonly look: Look; readonly size?: number }) {
  const mode = useMode();
  const tile: ViewStyle = {
    width: size,
    height: size,
    borderRadius: size * 0.3,
    backgroundColor: tileOf(look, mode),
  };
  return (
    <View style={[styles.tile, tile]} aria-hidden>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <G transform="translate(-2.88 0) scale(1.12)">
          <Bust look={look} />
        </G>
      </Svg>
    </View>
  );
}

/** Two or three people that overlap, for a group. The first one is in front. */
export function AvatarStack({
  children,
  size = 34,
  round = false,
  background,
}: {
  readonly children: readonly ReactNode[];
  readonly size?: number;
  readonly round?: boolean;
  /** Colour of the surface below, for the gap between two pictures. */
  readonly background: string;
}) {
  const step = 9;
  return (
    <View style={{ width: size + step * (children.length - 1) + 2, height: size + 4 }} aria-hidden>
      {children.map((child, index) => (
        <View
          key={index}
          style={{
            position: "absolute",
            zIndex: children.length - index,
            left: step * index - 2,
            borderWidth: 2,
            borderColor: background,
            backgroundColor: background,
            borderRadius: (round ? size / 2 : size * 0.3) + 2,
          }}
        >
          {child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ tile: { overflow: "hidden", flexShrink: 0 } });

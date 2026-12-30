import { StyleSheet, View } from "react-native";
import Svg, { G } from "react-native-svg";
import { ClubPicture } from "../Photo";
import { Bust } from "../people/HiddenPerson";
import { type Look, you } from "../people/look";
import { useColours } from "../theme";
import { ArtBox } from "./ArtBox";
import { cast } from "./cast";

export type Standing = {
  readonly look: Look;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly ghost?: boolean;
};

/** One person of a picture, for use inside an Svg. */
export function StandingPerson({ look, x, y, size, ghost }: Standing) {
  return (
    <G transform={`translate(${x} ${y}) scale(${size / 48})`}>
      <Bust look={look} ghost={ghost} />
    </G>
  );
}

const at = (look: Look, x: number, y: number, size: number): Standing => ({ look, x: x + size / 4, y, size });

// The field is 358 x 170, for the row 637 x 170, and stands on the bottom of its box.
const pictures = {
  /** Bring people: you and two others. */
  three: [at(cast.redHelmet, -20, 26, 150), at(cast.earFlaps, 158, 26, 150), at(you, 58, 8, 164)],
  /** Looking up: only you. */
  alone: [at(you, 50, -2, 172)],
  /** The result of looking up. */
  five: [
    at(cast.stoneCurls, -34, 34, 136),
    at(cast.beret, 190, 34, 136),
    at(cast.earFlaps, -2, 18, 152),
    at(cast.mossCrop, 132, 18, 152),
    at(you, 50, -2, 172),
  ],
  /** The same on a wide page, side by side. */
  row: [
    at(cast.mossCrop, -15, 34, 136),
    at(cast.redHelmet, 85, 18, 152),
    at(cast.earFlaps, 330, 18, 152),
    at(cast.stoneCurls, 447, 34, 136),
    at(you, 189, -2, 172),
  ],
  /** Nothing matches the filters. */
  two: [at(cast.mossCrop, -10, 14, 160), at(cast.stoneCurls, 128, 14, 160)],
  /** Left and right of the picture of a club. */
  apart: [at(cast.redHelmet, -46, 16, 154), at(cast.pineMop, 174, 16, 154)],
} as const satisfies Record<string, readonly Standing[]>;

function People({ picture }: { readonly picture: keyof typeof pictures }) {
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${picture === "row" ? 637 : 358} 170`}
      preserveAspectRatio="xMidYMax meet"
      style={styles.fill}
    >
      {pictures[picture].map((person, index) => (
        <StandingPerson key={index} {...person} />
      ))}
    </Svg>
  );
}

/** Paper people in a rounded box. `three` is 170 high, the others 190 to 200. */
export function Crowd({
  picture,
  height = 200,
}: {
  readonly picture: Exclude<keyof typeof pictures, "apart">;
  readonly height?: number;
}) {
  return (
    <ArtBox height={height}>
      <View style={styles.fill} aria-hidden>
        <People picture={picture} />
      </View>
    </ArtBox>
  );
}

/** Joining a club: its own picture between two people. It carries the message, so it stays with large text. */
export function ClubArt({ name, seed }: { readonly name: string; readonly seed: string }) {
  const colours = useColours();
  return (
    <ArtBox height={236} decorates={false} style={styles.centred}>
      <View style={styles.fill} aria-hidden>
        <People picture="apart" />
      </View>
      <View style={[styles.frame, { backgroundColor: colours.art }]}>
        <ClubPicture name={name} seed={seed} size={116} />
      </View>
    </ArtBox>
  );
}

/** Three friends at the edge of a tile, 150 x 150. */
export function FriendsArt() {
  return (
    <Svg width={150} height={150} viewBox="0 0 150 150" aria-hidden>
      <StandingPerson look={cast.redHelmet} x={-8} y={6} size={86} />
      <StandingPerson look={cast.earFlaps} x={72} y={6} size={86} />
      <StandingPerson look={cast.greenBobble} x={28} y={58} size={98} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  fill: { position: "absolute", inset: 0 },
  centred: { justifyContent: "center" },
  frame: { padding: 6, borderRadius: 41 },
});

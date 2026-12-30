import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Svg from "react-native-svg";
import { type Look, you } from "../people/look";
import { type RevealPhoto, RevealPerson } from "../people/RevealPerson";
import { type Mode, radius, useMode, useRoom } from "../theme";
import { ArtBox } from "./ArtBox";
import { cast } from "./cast";
import { type Standing, StandingPerson } from "./Crowd";
import { Drawing } from "./Drawing";
import { Lamplight } from "./Lamplight";
import { SCENE_LEFT, SCENE_WIDTH } from "./lampSizes";
import { awning, counter, goods, type SceneInk, spotLamp } from "./stallShapes";

const inks: Readonly<Record<Mode, Readonly<Record<SceneInk, string>>>> = {
  light: {
    post: "#A39A88",
    shadeLight: "#3A3A3A",
    shadeDark: "#222222",
    bulb: "#FCCD6C",
    awningRed: "#D9785C",
    awningCream: "#FFF8EA",
    counterTop: "#C9A67C",
    counterFront: "#A9835A",
  },
  dark: {
    post: "#4A463F",
    shadeLight: "#6A655C",
    shadeDark: "#4F4B44",
    bulb: "#FFE2A0",
    awningRed: "#A34630",
    awningCream: "#D9C7A6",
    counterTop: "#7A5A3A",
    counterFront: "#4F3A27",
  },
};

const people = {
  welcome: [
    { look: cast.leftSeller, x: -26, y: 80, size: 184 },
    { look: cast.rightSeller, x: 200, y: 80, size: 184 },
    { look: cast.middleSeller, x: 84, y: 88, size: 190 },
  ],
  empty: [
    { look: cast.ghostCap, x: -30, y: 92, size: 178, ghost: true },
    { look: cast.ghostCurls, x: 210, y: 92, size: 178, ghost: true },
    { look: you, x: 84, y: 94, size: 190 },
  ],
} as const satisfies Record<string, readonly Standing[]>;

const STALL_HEIGHT = 336;
/** Without the shelf, the people and the counter are left. */
const SHORT_HEIGHT = 276;
const EMPTY_HEIGHT = 306;

function SceneSvg({ height, children }: { readonly height: number; readonly children: ReactNode }) {
  return (
    <View style={styles.scene} aria-hidden>
      <Svg width={SCENE_WIDTH} height={height} viewBox={`${SCENE_LEFT} 0 ${SCENE_WIDTH} ${height}`}>
        {children}
      </Svg>
    </View>
  );
}

/** The market stall: open with three sellers on Welcome, with only you and two grey shapes on the empty market. */
export function Stall({
  scene,
  isTwice = false,
}: {
  readonly scene: keyof typeof people;
  /** Twice the size, in a browser. */
  readonly isTwice?: boolean;
}) {
  const sceneInks = inks[useMode()];
  const { isShort } = useRoom();
  const height = isShort ? SHORT_HEIGHT : scene === "empty" ? EMPTY_HEIGHT : STALL_HEIGHT;
  return (
    <ArtBox height={height} background="scene" style={[styles.box, isTwice && twice]}>
      <Lamplight name="stall" />
      <SceneSvg height={STALL_HEIGHT}>
        <Drawing picture={awning} inks={sceneInks} />
        {people[scene].map((person, index) => (
          <StandingPerson key={index} {...person} />
        ))}
        <Drawing picture={counter} inks={sceneInks} />
        {scene === "welcome" && <Drawing picture={goods} inks={sceneInks} />}
      </SceneSvg>
    </ArtBox>
  );
}

const WAITING_HEIGHT = 232;
const REVEALED_HEIGHT = 292;

/** Both open: the person under the one lamp. Before their details arrive only their leaf is open, without the lamp. */
export function RevealScene({
  look,
  photo,
  startsOpen,
  waiting = false,
  fills = false,
}: {
  readonly look: Look;
  readonly photo: RevealPhoto;
  /** Your details are out, theirs are not here. Turning it off opens the second leaf. */
  readonly waiting?: boolean;
  /** The whole side of a dialog. The lamp hangs on a cord then. */
  readonly fills?: boolean;
  /** When this was already seen. Nothing moves then. */
  readonly startsOpen?: boolean;
}) {
  const sceneInks = inks[useMode()];
  return (
    <ArtBox
      height={fills ? "100%" : waiting ? WAITING_HEIGHT : REVEALED_HEIGHT}
      background={waiting ? "art" : "scene"}
      decorates={false}
      style={fills ? styles.side : styles.box}
    >
      {!waiting && <View style={[styles.cord, { backgroundColor: sceneInks.post }]} />}
      {!waiting && (
        <View style={styles.spot}>
          <Lamplight name="spot" />
          <SceneSvg height={REVEALED_HEIGHT}>
            <Drawing picture={spotLamp} inks={sceneInks} />
          </SceneSvg>
        </View>
      )}
      <View style={styles.revealed}>
        <RevealPerson
          look={look}
          size={!waiting ? 260 : fills ? 380 : 224}
          theirs
          yours={!waiting}
          photo={photo}
          startsOpen={startsOpen}
        />
      </View>
    </ArtBox>
  );
}

/** Only whole numbers keep the squares of the lamplight sharp. The corners stay as round as they are. */
const twice = Platform.select({ web: { zoom: 2, borderRadius: radius.art / 2 } as object });

const styles = StyleSheet.create({
  box: { maxWidth: SCENE_WIDTH, alignSelf: "center" },
  scene: { position: "absolute", top: 0, left: "50%", marginLeft: -SCENE_WIDTH / 2 },
  side: { borderRadius: 0 },
  cord: { position: "absolute", top: 0, bottom: REVEALED_HEIGHT - 8, left: "50%", width: 3, marginLeft: -1.5 },
  spot: { position: "absolute", left: 0, right: 0, bottom: 0, height: REVEALED_HEIGHT, alignItems: "center" },
  revealed: { position: "absolute", bottom: 0 },
});

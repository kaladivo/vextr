import { Asset } from "expo-asset";
import type { Mode } from "../theme";
import { type LampName, lampHeights, SCENE_WIDTH } from "./lampSizes";

const files = {
  stall: {
    light: require("../../../assets/lamplight/stall-light.png"),
    dark: require("../../../assets/lamplight/stall-dark.png"),
  },
  spot: {
    light: require("../../../assets/lamplight/spot-light.png"),
    dark: require("../../../assets/lamplight/spot-dark.png"),
  },
} as const;

/** A browser can keep the squares sharp at any pixel ratio, so one file is enough. */
export function LamplightImage({ name, mode }: { readonly name: LampName; readonly mode: Mode }) {
  return (
    <img
      src={Asset.fromModule(files[name][mode]).uri}
      alt=""
      width={SCENE_WIDTH}
      height={lampHeights[name]}
      style={{ position: "absolute", left: "50%", marginLeft: -SCENE_WIDTH / 2, imageRendering: "pixelated" }}
    />
  );
}

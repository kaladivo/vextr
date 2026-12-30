import { Image } from "expo-image";
import { PixelRatio, useWindowDimensions } from "react-native";
import type { Mode } from "../theme";
import { type LampName, lampHeights, SCENE_WIDTH } from "./lampSizes";

// Scaling blurs the squares, so every common pixel ratio has files of its own size.
// 2x and 3x follow from the name of the file, the others are chosen here.
const files = {
  stall: {
    light: {
      whole: require("../../../assets/lamplight/stall-light.png"),
      2.625: require("../../../assets/lamplight/stall-light-2625.png"),
      2.75: require("../../../assets/lamplight/stall-light-2750.png"),
      3.5: require("../../../assets/lamplight/stall-light-3500.png"),
    },
    dark: {
      whole: require("../../../assets/lamplight/stall-dark.png"),
      2.625: require("../../../assets/lamplight/stall-dark-2625.png"),
      2.75: require("../../../assets/lamplight/stall-dark-2750.png"),
      3.5: require("../../../assets/lamplight/stall-dark-3500.png"),
    },
  },
  spot: {
    light: {
      whole: require("../../../assets/lamplight/spot-light.png"),
      2.625: require("../../../assets/lamplight/spot-light-2625.png"),
      2.75: require("../../../assets/lamplight/spot-light-2750.png"),
      3.5: require("../../../assets/lamplight/spot-light-3500.png"),
    },
    dark: {
      whole: require("../../../assets/lamplight/spot-dark.png"),
      2.625: require("../../../assets/lamplight/spot-dark-2625.png"),
      2.75: require("../../../assets/lamplight/spot-dark-2750.png"),
      3.5: require("../../../assets/lamplight/spot-dark-3500.png"),
    },
  },
} as const;

const fractions = [2.625, 2.75, 3.5] as const;

const fraction = fractions.find((ratio) => Math.abs(ratio - PixelRatio.get()) < 0.02);

export function LamplightImage({ name, mode }: { readonly name: LampName; readonly mode: Mode }) {
  const { width } = useWindowDimensions();
  return (
    <Image
      source={files[name][mode][fraction ?? "whole"]}
      contentFit="fill"
      allowDownscaling={false}
      style={{
        position: "absolute",
        left: "50%",
        // The box is centred on the screen, so half of an odd width would put every square between two pixels.
        marginLeft: PixelRatio.roundToNearestPixel(width / 2 - SCENE_WIDTH / 2) - width / 2,
        width: SCENE_WIDTH,
        height: lampHeights[name],
      }}
    />
  );
}

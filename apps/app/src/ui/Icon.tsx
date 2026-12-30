import Svg from "react-native-svg";
import { Drawing } from "./art/Drawing";
import { type IconName, icons } from "./icons";
import { type Colour, useColours } from "./theme";

export type { IconName } from "./icons";

const whole = { flexShrink: 0 };

export function Icon({
  name,
  size = 24,
  colour = "ink",
}: {
  readonly name: IconName;
  readonly size?: number;
  readonly colour?: Colour;
}) {
  const colours = useColours();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={whole} aria-hidden>
      <Drawing picture={icons[name]} inks={{ icon: colours[colour] }} />
    </Svg>
  );
}

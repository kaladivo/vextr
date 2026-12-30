import { G, Path } from "react-native-svg";
import type { Picture } from "./shapes";

/** Draws a picture inside an Svg. */
export function Drawing<Ink extends string>({
  picture,
  inks,
}: {
  readonly picture: Picture<Ink>;
  readonly inks: Readonly<Record<Ink, string>>;
}) {
  const colours: Readonly<Record<string, string>> = inks;
  const colour = (name: string | undefined) => (name === undefined ? "none" : (colours[name] ?? name));

  return picture.map((piece, index) =>
    "shapes" in piece ? (
      <G key={index} transform={piece.transform}>
        <Drawing picture={piece.shapes} inks={inks} />
      </G>
    ) : (
      <Path
        key={index}
        d={piece.d}
        fill={colour(piece.fill)}
        fillRule={piece.evenOdd ? "evenodd" : "nonzero"}
        opacity={piece.opacity ?? 1}
        {...(piece.stroke !== undefined && {
          stroke: colour(piece.stroke),
          strokeWidth: piece.width ?? 1,
          strokeLinecap: piece.flat ? "butt" : "round",
          strokeLinejoin: "round",
        })}
      />
    ),
  );
}

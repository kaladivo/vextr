import type { Picture } from "../../../app/src/ui/art/shapes";
import { type IconName, icons } from "../../../app/src/ui/icons";

const colour = (ink: string | undefined) => {
  if (ink === undefined) return "none";
  if (ink === "icon") return "currentColor";
  return ink.startsWith("#") ? ink : `var(--${ink})`;
};

/** The drawings of the app as SVG. A name of a colour becomes the CSS variable with that name. */
export const draw = <Ink extends string>(picture: Picture<Ink>): string =>
  picture
    .map((piece) => {
      if ("shapes" in piece) return `<g transform="${piece.transform}">${draw(piece.shapes)}</g>`;
      const line =
        piece.stroke === undefined
          ? ""
          : ` stroke="${colour(piece.stroke)}" stroke-width="${piece.width ?? 1}" stroke-linejoin="round"${piece.flat ? "" : ' stroke-linecap="round"'}`;
      const rule = piece.evenOdd ? ' fill-rule="evenodd"' : "";
      const opacity = piece.opacity === undefined ? "" : ` opacity="${piece.opacity}"`;
      return `<path d="${piece.d}" fill="${colour(piece.fill)}"${rule}${line}${opacity}/>`;
    })
    .join("");

export const icon = (name: IconName) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${draw(icons[name])}</svg>`;

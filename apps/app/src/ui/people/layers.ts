import type { Picture } from "../art/shapes";
import type { Mode } from "../theme";
import type { Look } from "./look";
import { coats, hairColours, type Ink, papers, tops } from "./wardrobe";

type Layer = Picture<Ink>;
export type Inks = Readonly<Record<Ink, string>>;

const face = {
  light: { face: "#FFFFFF", fold: "#DDE3E6", neck: "#BFC8CD" },
  dark: { face: "#F4F6F7", fold: "#CBD3D8", neck: "#98A3AA" },
};

const ghost = {
  light: { pale: "#D0C8B7", dark: "#C2B9A6" },
  dark: { pale: "#3B3B38", dark: "#454542" },
};

const paperOf = (index: number, mode: Mode) => {
  const [tile, left, right, trim] = (papers[index] ?? papers[0]!)[mode];
  return { tile, left, right, trim };
};

export const tileOf = (look: Look, mode: Mode) => paperOf(look.papers, mode).tile;

/** "accent" depends on the leaf, so the leaves bring their own. */
export const inksOf = (look: Look, mode: Mode): Inks => {
  const coat = paperOf(look.papers, mode);
  const hat = look.hat === "you" ? { left: "#F0B23F", right: "#FCCD6C", trim: "#F0B23F" } : paperOf(look.hat, mode);
  return {
    ...face[mode],
    left: coat.left,
    right: coat.right,
    accent: coat.left,
    trim: coat.trim,
    hair: (hairColours[look.hair] ?? hairColours[0]!)[mode],
    hatDark: hat.left,
    hatLight: hat.right,
    hatTrim: hat.trim,
  };
};

/** Someone who is not here yet, without any colour. */
export const ghostInks = (mode: Mode): Inks => {
  const { pale, dark } = ghost[mode];
  return {
    face: pale,
    fold: pale,
    neck: dark,
    left: dark,
    right: pale,
    accent: dark,
    trim: dark,
    hair: dark,
    hatDark: dark,
    hatLight: pale,
    hatTrim: dark,
  };
};

const HOOD: Layer = [
  { d: "M10.5 34C10.5 26 15 22 24 22V34Z", fill: "right" },
  { d: "M37.5 34C37.5 26 33 22 24 22V34Z", fill: "left" },
];
const NECK: Layer = [
  {
    d: "M19.2 25H28.8V30.6Q24 35.4 19.2 30.6Z",
    fill: "neck",
  },
];
const SHIRT: Layer = [{ d: "M17.4 29.2H30.6L30 44H18Z", fill: "trim" }];
/** Wide enough to be seen between two open leaves. */
const WIDE_SHIRT: Layer = [
  {
    d: "M17.4 29.2H30.6C36 30.5 40 33 40 40V120H8V40C8 33 12 30.5 17.4 29.2Z",
    fill: "trim",
  },
];
const EARS: Layer = [
  { d: "M12.8 20a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0Z", fill: "face" },
  { d: "M31 20a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0Z", fill: "fold" },
];
const FACE: Layer = [
  {
    d: "M14.8 19a9.2 10.2 0 1 0 18.4 0a9.2 10.2 0 1 0 -18.4 0Z",
    fill: "face",
  },
  { d: "M24 8.8A9.2 10.2 0 0 1 24 29.2Z", fill: "fold" },
];

/** Cut to the edge of the leaf by hand, so that no clip path is needed. */
const LOWER_STRIPES =
  "M43.5 39.6L43.58 40.1L43.66 40.6L43.71 41.1L43.75 41.6H24V39.6ZM24 43.8H43.8V45.8H24ZM24 48H43.8V50H24ZM24 52.2H43.8V54.2H24ZM24 56.4H43.8V58.4H24Z";
const BUTTONS =
  "M25.25 40.4a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0 -2.7 0ZM25.25 46a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0 -2.7 0ZM25.25 51.6a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0 -2.7 0ZM25.25 57.2a1.35 1.35 0 1 0 2.7 0a1.35 1.35 0 1 0 -2.7 0Z";
const POCKET = "M33 36.8H39.4V40.2A2 2 0 0 1 37.4 42.2H35A2 2 0 0 1 33 40.2Z";

const cutOf = (look: Look, topStripe: string, side: "left" | "right"): Layer => {
  if (look.cut === "stripes") return [{ d: topStripe + LOWER_STRIPES, fill: "trim", opacity: 0.9 }];
  if (side === "left") return [];
  if (look.cut === "buttons") return [{ d: BUTTONS, fill: "trim" }];
  if (look.cut === "pocket") return [{ d: POCKET, fill: "accent" }];
  return [];
};

/**
 * The flat layers from back to front. The leaves run down to y = 120, so that no edge shows when they open around (24, 50).
 */
export const layersOf = (look: Look, { open }: { readonly open: boolean }) => {
  const top = tops[look.top] ?? tops[0]!;
  const coat = coats[look.coat] ?? coats[0]!;
  const tilt = `rotate(${look.tilt * 4} 24 30)`;
  const leaf = (side: "left" | "right"): Layer => [
    { d: coat.leaf, fill: side },
    ...cutOf(look, coat.topStripe, side),
    ...coat.trim,
  ];
  return {
    hood: coat.name === "hood" ? HOOD : [],
    hairBehind: [{ transform: tilt, shapes: top.behind }] satisfies Layer,
    neck: [...(open ? WIDE_SHIRT : SHIRT), ...NECK],
    head: [
      {
        transform: tilt,
        shapes: [...(top.ears ? EARS : []), ...FACE, ...top.front],
      },
    ] satisfies Layer,
    // Shut, it runs 0.2 under the right leaf so that no gap can appear.
    left: [{ transform: `matrix(-1 0 0 1 ${open ? 48 : 48.2} 0)`, shapes: leaf("left") }] satisfies Layer,
    right: leaf("right"),
  };
};

export const leafInks = (inks: Inks, side: "left" | "right"): Inks => ({
  ...inks,
  accent: side === "left" ? inks.right : inks.left,
});

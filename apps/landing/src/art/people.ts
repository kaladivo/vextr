import type { Picture } from "../../../app/src/ui/art/shapes";
import { layersOf } from "../../../app/src/ui/people/layers";
import type { Cut, Look } from "../../../app/src/ui/people/look";
import { hairColours, type Ink, papers } from "../../../app/src/ui/people/wardrobe";
import { draw } from "./draw";

const look = (
  paper: number,
  top: number,
  coat: number,
  cut: Cut,
  hair: number,
  tilt: Look["tilt"] = 0,
  hat: Look["hat"] = paper,
): Look => ({ papers: paper, top, coat, cut, hair, tilt, hat });

export const cast = {
  you: look(0, 0, 0, "buttons", 1, 0, "you"),
  eva: look(4, 5, 0, "buttons", 3, 1),
  friend: look(6, 10, 4, "plain", 1, 0, 0),
  tom: look(2, 2, 4, "plain", 2, -1),
  someone: look(3, 7, 3, "pocket", 2, 1, 1),
  cyclist: look(7, 3, 3, "plain", 2, -1, 4),
  crop: look(2, 2, 2, "stripes", 2, -1),
  curls: look(5, 5, 0, "buttons", 0, -1),
  beret: look(4, 4, 4, "plain", 3, -1, 1),
  flaps: look(7, 10, 2, "stripes", 2, 1, 6),
  mop: look(4, 9, 4, "buttons", 1),
  cap: look(2, 1, 0, "buttons", 2, -1, 1),
  bobble: look(0, 0, 0, "buttons", 1, 0, 2),
  muffs: look(1, 8, 1, "buttons", 3, 0, 4),
  beanie: look(5, 3, 3, "plain", 1, 1, 7),
  phones: look(1, 11, 2, "buttons", 0, 0, 0),
  bucket: look(3, 6, 1, "stripes", 3, -1, 2),
  duskMop: look(7, 9, 0, "pocket", 3, 1),
  roseCap: look(6, 1, 3, "pocket", 0, 1, 4),
  clayBeanie: look(1, 3, 4, "plain", 2, -1, 0),
};

const faceIn = (skin: string, shade: string, eyes: string, details: string) =>
  `<g class="skin"><circle cx="14.9" cy="20" r="2.1" fill="${skin}"/><circle cx="33.1" cy="20" r="2.1" fill="${shade}"/><ellipse cx="24" cy="19" rx="9.2" ry="10.2" fill="${skin}"/><path d="M24 8.8A9.2 10.2 0 0 1 24 29.2Z" fill="${shade}"/>${details}<circle cx="20.2" cy="19.6" r="1.15" fill="${eyes}"/><circle cx="27.8" cy="19.6" r="1.15" fill="${eyes}"/></g>`;

const faces = {
  you: faceIn(
    "#F0BE9B",
    "#DDA17C",
    "#2E1D14",
    '<g fill="#E2866B" opacity=".55"><circle cx="18" cy="22.6" r="1.7"/><circle cx="30" cy="22.6" r="1.7"/></g><path d="M21 24.4Q24 27.2 27 24.4" fill="none" stroke="#8A3B2C" stroke-width="1.2" stroke-linecap="round"/>',
  ),
  friend: faceIn(
    "#B97A52",
    "#9C6040",
    "#24150D",
    '<path d="M14.9 20.5C15.6 26 18.5 30.4 24 30.4S32.4 26 33.1 20.5C31 22.6 28.6 22.3 26.6 22.3H21.4C19.4 22.3 17 22.6 14.9 20.5Z" fill="#3B241A"/><path d="M21.6 24.8Q24 26.8 26.4 24.8Z" fill="#F4E9DC"/>',
  ),
};

export type Face = keyof typeof faces;

const headWith = (head: Picture<Ink>, face: Face | undefined): string => {
  const [group] = head;
  if (!face || !group || !("shapes" in group)) return draw(head);
  const hairline = group.shapes.findLastIndex((shape) => "fill" in shape && shape.fill === "fold") + 1;
  return `<g transform="${group.transform}">${draw(group.shapes.slice(0, hairline))}${faces[face]}${draw(group.shapes.slice(hairline))}</g>`;
};

/** One person on a 48 grid. With a face the coat can open and show it. */
export const person = (who: Look, face?: Face) => {
  const layers = layersOf(who, { open: face !== undefined });
  return `<g class="person paper${who.papers} hair${who.hair} hat${who.hat}">${draw(layers.hood)}${draw(layers.hairBehind)}${draw(layers.neck)}${headWith(layers.head, face)}<g class="leaf left">${draw(layers.left)}</g><g class="leaf right">${draw(layers.right)}</g></g>`;
};

export const figure = (who: Look, height: number, face?: Face) =>
  `<svg class="figure" viewBox="0 0 48 ${height}" aria-hidden="true">${person(who, face)}</svg>`;

export const avatar = (who: Look) =>
  `<svg class="avatar paper${who.papers}" viewBox="0 0 48 48" aria-hidden="true"><path d="M0 0H48V48H0Z" fill="var(--wall)"/><g transform="translate(-2.88 0) scale(1.12)">${person(who)}</g></svg>`;

const hatRule = (name: string | number, left: string, right: string, trim: string) =>
  `.hat${name}{--hatDark:${left};--hatLight:${right};--hatTrim:${trim}}`;

export const paperCss = (mode: "light" | "dark") =>
  [
    ...papers.flatMap((paper, index) => {
      const [wall, left, right, trim] = paper[mode];
      return [
        `.paper${index}{--wall:${wall};--left:${left};--right:${right};--trim:${trim}}`,
        hatRule(index, left, right, trim),
      ];
    }),
    ...hairColours.map((hair, index) => `.hair${index}{--hair:${hair[mode]}}`),
    hatRule("you", "#F0B23F", "#FCCD6C", "#F0B23F"),
  ].join("\n");

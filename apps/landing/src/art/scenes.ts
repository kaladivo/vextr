import { icons } from "../../../app/src/ui/icons";
import type { Look } from "../../../app/src/ui/people/look";
import { type Point, route } from "../route";
import { draw } from "./draw";
import { cast, type Face, person } from "./people";

/** The pictures of the page about the network. Coats go on below, for frames that are higher. */
export const WIDTH = 360;
export const HEIGHT = 250;

export const at = (x: number, y: number, art: string, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">${art}</g>`;

/** `x` is the middle of the person and `top` the upper end. */
export const stand = (who: Look, x: number, top: number, size: number, face?: Face) => at(x - size / 2, top, person(who, face), size / 48);

export const thread = (...points: readonly [Point, ...Point[]]) => {
  const { line, knots } = route(points, 6.5);
  return `<g class="yarn"><path d="${line}"/>${knots}</g>`;
};

const code = `<rect width="86" height="86" rx="14" fill="#FFFFFF"/><g color="#141414" transform="translate(10 10) scale(2.75)">${draw(icons.qr)}</g>`;

const contacts = ["#C9644A", "#378486", "#875F9C", "#4A78AB"]
  .map((colour, row) => at(13, 24 + row * 27, `<circle cx="8" cy="8" r="8" fill="${colour}"/><rect x="23" y="4" width="${[40, 34, 42, 30][row]}" height="8" rx="4" fill="#B7B7B1"/>`))
  .join("");
const phone = `<rect width="92" height="158" rx="15" fill="#141414"/><rect x="5" y="5" width="82" height="148" rx="11" fill="#F7F7F4"/>${contacts}`;

export const byCode =
  stand(cast.you, 84, 42, 172) + stand(cast.eva, 276, 46, 172) + thread([84, 197], [180, 181], [276, 201]) + at(137, 92, code);

export const byFollows =
  stand(cast.beret, 196, 44, 112) +
  `<g class="ghost">${stand(cast.crop, 322, 44, 112)}</g>` +
  stand(cast.bobble, 259, 62, 126) +
  stand(cast.you, 84, 56, 182) +
  thread([84, 220], [196, 145]) +
  thread([84, 220], [259, 176]);

export const byPhone =
  stand(cast.you, 74, 48, 172) +
  stand(cast.curls, 290, 48, 172) +
  at(136, 40, phone) +
  thread([74, 203], [158, 126], [290, 203]);

export const hidden = stand(cast.you, 100, 40, 190) + stand(cast.friend, 260, 40, 190) + thread([100, 211], [260, 211]);
export const revealed =
  stand(cast.you, 100, 40, 190, "you") + stand(cast.friend, 260, 40, 190, "friend") + thread([100, 211], [260, 211]);

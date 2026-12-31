import { icons } from "../../../app/src/ui/icons";
import type { Look } from "../../../app/src/ui/people/look";
import { type Point, route } from "../route";
import { draw } from "./draw";
import { cast, type Face, person } from "./people";
import { serverBox } from "./things";

/** The pictures of the page about the network. Coats and shelves go on below, for frames that are higher. */
export const WIDTH = 360;
export const HEIGHT = 250;
export const TALL = 290;
export const TALLEST = 400;

const at = (x: number, y: number, art: string, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">${art}</g>`;

/** `x` is the middle of the person and `top` the upper end. */
const stand = (who: Look, x: number, top: number, size: number, face?: Face) => at(x - size / 2, top, person(who, face), size / 48);

const thread = (...points: readonly [Point, ...Point[]]) => {
  const { line, knots } = route(points, 6.5);
  return `<g class="yarn"><path d="${line}"/>${knots}</g>`;
};

const YELLOW = ["#F0B23F", "#FCCD6C"] as const;

const LEFT_OF_KEY = "M0-14A14 14 0 0 0-5 13.1V46H0V5A5 5 0 0 1 0-5Z";
const RIGHT_OF_KEY = "M0-14A14 14 0 0 1 5 13.1V28H12V34H5V39H10V45H5V46H0V5A5 5 0 0 0 0-5Z";

/** Hangs from its ring at 0, 0. */
const key = ([left, right]: readonly [string, string]) => `<path d="${LEFT_OF_KEY}" fill="${left}"/><path d="${RIGHT_OF_KEY}" fill="${right}"/>`;

const envelope =
  '<path d="M0-26H-36A4 4 0 0 0-40-22V22A4 4 0 0 0-36 26H0Z" fill="#FFF8EA"/><path d="M0-26H36A4 4 0 0 1 40-22V22A4 4 0 0 1 36 26H0Z" fill="#EFE1C4"/><path d="M-39-25L0 8L39-25A4 4 0 0 0 36-26H-36A4 4 0 0 0-39-25Z" fill="#D9C7A6"/><circle cy="4" r="9" fill="#F0B23F"/>';

/** A shelf with a relay, from `left` to `right`. */
const relay = (left: number, right: number, top: number) =>
  `${at((left + right) / 2 - 51, top, serverBox("#6C9BCB", "#4A78AB", "nodes"), 1.11)}<path d="M${left} ${top + 86}H${right}V${2 * TALL}H${left}Z" fill="var(--counterFront)"/><path d="M${left} ${top + 86}H${right}V${top + 97}H${left}Z" fill="var(--counterTop)"/>`;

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

export const share =
  stand(cast.you, 66, 72, 150) +
  stand(cast.friend, 294, 72, 150) +
  stand(cast.eva, 180, 46, 178) +
  thread([180, 206], [66, 207]) +
  thread([180, 206], [294, 207]) +
  at(123, 220, key(YELLOW)) +
  at(237, 220, key(YELLOW));

export const post = `${stand(cast.friend, 88, 64, 180)}${relay(214, WIDTH, 116)}${thread([88, 226], [287, 184])}${at(186, 210, envelope)}`;

export const read = `${stand(cast.you, 262, 40, 172)}${relay(0, 142, 56)}${thread([71, 124], [262, 194])}${at(158, 170, key(YELLOW))}`;

/** Two directories give the halves of one key. */
export const halves =
  `<g class="ghost">${stand(cast.eva, 180, 14, 190)}</g><path d="M94 122Q98 200 170 230M266 122Q262 200 190 230" class="given"/>` +
  at(10, 30, serverBox("#D27A60", "#A34630", "doc"), 1.1) +
  at(249, 30, serverBox("#A67DBB", "#875F9C", "doc"), 1.1) +
  stand(cast.you, 72, 208, 168) +
  stand(cast.someone, 288, 208, 168) +
  thread([72, 359], [180, 236], [288, 359]) +
  at(180, 236, key(["#D27A60", "#A67DBB"]), 1.7);

export const hidden = stand(cast.you, 100, 40, 190) + stand(cast.friend, 260, 40, 190) + thread([100, 211], [260, 211]);
export const revealed =
  stand(cast.you, 100, 40, 190, "you") + stand(cast.friend, 260, 40, 190, "friend") + thread([100, 211], [260, 211]);

import type { Picture } from "../../../app/src/ui/art/shapes";
import { goods, spotLamp } from "../../../app/src/ui/art/stallShapes";
import { draw } from "./draw";
import { cast, person } from "./people";

const WIDTH = 868;
const HEIGHT = 336;
/** The counter runs past the picture, so that no coat shows at its edge. */
const BELOW = HEIGHT + 9;
const MIDDLE = WIDTH / 2;
const STEP = 124;
const STRIPE = 358 / 9;
const LAMP_IN_APP = 179;

export const lamp = `<svg viewBox="148 0 62 32" aria-hidden="true">${draw(spotLamp)}</svg>`;

const radio: Picture = [
  { d: "M-6-32L16-52", stroke: "#D9D4C8", width: 2.5 },
  { d: "M0-34H-23A5 5 0 0 0-28-29V-5A5 5 0 0 0-23 0H0Z", fill: "#D27A60" },
  { d: "M0-34H23A5 5 0 0 1 28-29V-5A5 5 0 0 1 23 0H0Z", fill: "#A34630" },
  { d: "M-23-17a9 9 0 1 0 18 0a9 9 0 1 0-18 0Z", fill: "#F2E3C2" },
  { d: "M4-25H22M4-18H22", stroke: "#F2E3C2", width: 3 },
  { d: "M14-9a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0Z", fill: "#FCCD6C" },
];

const bread: Picture = [
  { d: "M0-30H-14C-32-30-32-14-24-13V0H0Z", fill: "#DDA66A" },
  { d: "M0-30H14C32-30 32-14 24-13V0H0Z", fill: "#C08548" },
  { d: "M-10-23L-15-13M2-23L-3-13M14-23L9-13", stroke: "#F2E3C2", width: 3 },
];

const goodsOfApp = goods.flatMap((item) => ("shapes" in item ? [item.shapes] : []));

/** One thing in front of each person. The style sheet moves them closer together on phones. */
const wares = [radio, ...goodsOfApp, bread]
  .map((shapes, index) => `<g class="ware" style="--place:${index - 3}">${draw(shapes)}</g>`)
  .join("");

const people = [cast.cap, cast.eva, cast.friend, cast.you, cast.someone, cast.mop, cast.flaps].map((who, index) => ({
  who,
  x: MIDDLE + (index - 3) * STEP,
  top: index % 2 ? 108 : 100,
}));

const awning = Array.from({ length: 23 }, (_, index) => {
  const x = MIDDLE + (index - 11.5) * STRIPE;
  return `<path d="M${(x - 0.2).toFixed(2)} 0H${(x + STRIPE + 0.2).toFixed(2)}V34A${STRIPE / 2} ${STRIPE / 2} 0 0 1 ${x.toFixed(2)} 34Z" fill="var(--awning${index % 2})"/>`;
}).join("");

const percent = (part: number, whole: number) => `${((part / whole) * 100).toFixed(2)}%`;

export const stallPins = people.map(({ x, top }) => ({ left: percent(x, WIDTH), top: percent(top + 134, HEIGHT) }));

export const stallPicture = `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}"><path d="M208 0V336M660 0V336" stroke="var(--post)" stroke-width="7"/></svg>
<div class="glow"></div>
<svg viewBox="0 0 ${WIDTH} ${HEIGHT}"><g transform="translate(${MIDDLE - LAMP_IN_APP} 66)"><path d="M${LAMP_IN_APP}-30V4" stroke="var(--post)" stroke-width="3"/>${draw(spotLamp)}</g>${awning}
${people.map(({ who, x, top }) => `<g transform="translate(${x - 75} ${top}) scale(3.125)">${person(who)}</g>`).join("")}
<path d="M0 258H${WIDTH}V${BELOW}H0Z" fill="var(--counterFront)"/><path d="M0 328H${WIDTH}V${BELOW}H0ZM0 256H${WIDTH}V268H0Z" fill="var(--counterTop)"/>${wares}</svg>`;

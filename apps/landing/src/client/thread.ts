import { type Point, sag } from "../route";
import { all, isCalm, numberIn, one } from "./dom";

type Box = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
type Stop = {
  readonly at: Point;
  readonly from: string | undefined;
  readonly depth: number | undefined;
  readonly home: HTMLElement;
  readonly panel: Box;
  /** The thread runs here, in the gap under the panel. */
  readonly below: number;
};

const SAMPLES = 400;
/** The thread is drawn down to this part of the window, and to its lower edge where the page ends. */
const EYE = 0.78;

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const towards = (from: Point, to: Point, length: number): Point => {
  const part = length / (distance(from, to) || 1);
  return [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
};

/** A path through all points with round corners. */
const bend = (points: readonly Point[], radius: number) =>
  points
    .slice(1)
    .map((corner, index) => {
      const before = points[index] ?? corner;
      const after = points[index + 2];
      if (!after) return `L${corner}`;
      const round = Math.min(radius, distance(before, corner) / 2, distance(corner, after) / 2);
      return `L${towards(corner, before, round)}Q${corner} ${towards(corner, after, round)}`;
    })
    .join("");

/** The long thread through the page. Returns what to call when anything moved. */
export const startThread = () => {
  const main = one("main");
  const thread = one<SVGSVGElement>(".thread");
  const line = one<SVGPathElement>("path", thread);
  const night = one(".night");
  const goalButton = one(".end .button");

  /** How far down the thread has come at each sample. */
  let depths: number[] = [];
  let length = 0;
  let drawn = 0;
  let firstLink = 0;
  let facesAt = 0;
  let frame = 0;

  const findStops = (boxOf: (element: Element) => Box): Stop[] =>
    all(".pin")
      .toSorted((a, b) => Number(a.dataset.order) - Number(b.dataset.order))
      .flatMap((pin) => {
        const home = pin.closest<HTMLElement>(".panel, .stall");
        if (!home) return [];
        const { left, top } = boxOf(pin);
        const panel = boxOf(home);
        if (left < panel.left + 20 || left > panel.right - 20) return [];
        const { from, sag: depth } = pin.dataset;
        return [
          {
            at: [left, top],
            from,
            depth: depth === undefined ? undefined : Number(depth),
            home,
            panel,
            below: numberIn(home, "--gap") / 2,
          },
        ];
      });

  const measure = (path: string) => {
    line.setAttribute("d", path);
    return line.getTotalLength();
  };

  const pull = () => {
    cancelAnimationFrame(frame);
    const below = innerHeight * (1 - EYE);
    const left = document.documentElement.scrollHeight - innerHeight - scrollY;
    const eye = innerHeight - Math.min(below, left) - main.getBoundingClientRect().top;
    const next = depths.findIndex((depth) => depth > eye);
    const reached = next < 0 ? length : (Math.max(0, next - 1) / SAMPLES) * length;
    const goal = Math.max(drawn, firstLink, reached);
    drawn = goal - drawn < 1 ? goal : drawn + (goal - drawn) * 0.14;
    line.style.strokeDashoffset = String(length - drawn);
    const depth = depths[Math.round((drawn / length) * SAMPLES)] ?? 0;
    for (const knot of all<SVGCircleElement>("circle", thread))
      knot.style.opacity = depth >= knot.cy.baseVal.value - 2 ? "1" : "0";
    if (drawn >= facesAt - 30) night.classList.remove("before");
    if (drawn < goal) frame = requestAnimationFrame(pull);
  };

  addEventListener("scroll", pull, { passive: true });

  return () => {
    const base = main.getBoundingClientRect();
    const boxOf = (element: Element): Box => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { left: left - base.left, right: right - base.left, top: top - base.top, bottom: bottom - base.top };
    };
    const lane = numberIn(main, "--lane");
    const [radius, knot] = lane > 20 ? [48, 10] : [22, 7];
    const stops = findStops(boxOf);
    const [start, ...others] = stops;
    const last = stops.at(-1);
    if (!start || !last) return;

    // How many people stand in the stall depends on the width. The thread comes to the first of them from the left.
    const firstInStall = stops.find(({ home }) => home.matches(".stall"));
    let path = `M${start.at}`;
    let toFaces = path;
    let toEva = path;
    others.forEach((stop, index) => {
      const before = stops[index] ?? start;
      const from = stop === firstInStall ? "left" : stop.from;
      if (from) {
        const x = from === "left" ? stop.panel.left - lane : stop.panel.right + lane;
        const under = before.panel.bottom + before.below;
        path += bend([before.at, [before.at[0], under], [x, under], [x, stop.at[1]], stop.at], radius);
      } else path += sag(before.at, stop.at, stop.depth);
      if (index === 0) toEva = path;
      if (stop.home === night) toFaces = path;
    });
    const goal = boxOf(goalButton);
    const middle = (goal.top + goal.bottom) / 2;
    const side = goal.right + lane;
    path += bend([last.at, [side, last.at[1]], [side, middle], [goal.right - 2, middle]], radius);

    firstLink = measure(toEva);
    facesAt = measure(toFaces);
    const before = length;
    length = measure(path);
    drawn = isCalm ? length : before && (drawn / before) * length;
    line.style.strokeDasharray = `${length} ${length}`;
    let deepest = 0;
    depths = Array.from({ length: SAMPLES + 1 }, (_, sample) => {
      deepest = Math.max(deepest, line.getPointAtLength((length * sample) / SAMPLES).y);
      return deepest;
    });

    thread.setAttribute("height", String(base.height));
    for (const circle of all("circle", thread)) circle.remove();
    const circles = stops.map(({ at: [x, y] }) => `<circle cx="${x}" cy="${y}" r="${knot}"/>`);
    thread.insertAdjacentHTML("beforeend", circles.join(""));
    pull();
  };
};

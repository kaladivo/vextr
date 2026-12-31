export type Point = readonly [x: number, y: number];

/** The thread hangs down a little between two knots. */
export const sag = ([ax, ay]: Point, [bx, by]: Point, depth = Math.min(46, Math.abs(ax - bx) / 7)) =>
  `Q${(ax + bx) / 2} ${Math.max(ay, by) + depth} ${bx} ${by}`;

export const route = ([start, ...stops]: readonly [Point, ...Point[]], radius = 9) => ({
  line: `M${start}${stops.map((stop, index) => sag(stops[index - 1] ?? start, stop)).join("")}`,
  knots: [start, ...stops].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${radius}"/>`).join(""),
});

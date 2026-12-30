import type { Picture } from "./shapes";

export type SceneInk =
  "post" | "shadeLight" | "shadeDark" | "bulb" | "awningRed" | "awningCream" | "counterTop" | "counterFront";

/** Drawn on a field 450 wide that starts at x = -46, so that the middle 358 is what a 390 phone shows. */
export const awning: Picture<SceneInk> = [
  { d: "M24 0V336M334 0V336", stroke: "post", width: 7, flat: true },
  { d: "M179 40V66", stroke: "post", width: 3, flat: true },
  { d: "M172 61H179V84H148C148 70 159 66 172 65Z", fill: "shadeLight" },
  { d: "M186 61H179V84H210C210 70 199 66 186 65Z", fill: "shadeDark" },
  {
    d: "M157.5 84h43a2.5 2.5 0 0 1 2.5 2.5v0a2.5 2.5 0 0 1 -2.5 2.5h-43a2.5 2.5 0 0 1 -2.5 -2.5v0a2.5 2.5 0 0 1 2.5 -2.5Z",
    fill: "bulb",
  },
  {
    d: "M-79.756 0H-39.578V34A19.889 19.889 0 0 1 -79.556 34Z",
    fill: "awningRed",
  },
  {
    d: "M-39.978 0H0.2V34A19.889 19.889 0 0 1 -39.778 34Z",
    fill: "awningCream",
  },
  { d: "M-0.2 0H39.978V34A19.889 19.889 0 0 1 0 34Z", fill: "awningRed" },
  {
    d: "M39.578 0H79.756V34A19.889 19.889 0 0 1 39.778 34Z",
    fill: "awningCream",
  },
  {
    d: "M79.356 0H119.533V34A19.889 19.889 0 0 1 79.556 34Z",
    fill: "awningRed",
  },
  {
    d: "M119.133 0H159.311V34A19.889 19.889 0 0 1 119.333 34Z",
    fill: "awningCream",
  },
  {
    d: "M158.911 0H199.089V34A19.889 19.889 0 0 1 159.111 34Z",
    fill: "awningRed",
  },
  {
    d: "M198.689 0H238.867V34A19.889 19.889 0 0 1 198.889 34Z",
    fill: "awningCream",
  },
  {
    d: "M238.467 0H278.644V34A19.889 19.889 0 0 1 238.667 34Z",
    fill: "awningRed",
  },
  {
    d: "M278.244 0H318.422V34A19.889 19.889 0 0 1 278.444 34Z",
    fill: "awningCream",
  },
  {
    d: "M318.022 0H358.2V34A19.889 19.889 0 0 1 318.222 34Z",
    fill: "awningRed",
  },
  { d: "M357.8 0H397.978V34A19.889 19.889 0 0 1 358 34Z", fill: "awningCream" },
  {
    d: "M397.578 0H437.756V34A19.889 19.889 0 0 1 397.778 34Z",
    fill: "awningRed",
  },
];

export const spotLamp: Picture<SceneInk> = [
  { d: "M179 0V8", stroke: "post", width: 3, flat: true },
  { d: "M172 3H179V26H148C148 12 159 8 172 7Z", fill: "shadeLight" },
  { d: "M186 3H179V26H210C210 12 199 8 186 7Z", fill: "shadeDark" },
  {
    d: "M157.5 26h43a2.5 2.5 0 0 1 2.5 2.5v0a2.5 2.5 0 0 1 -2.5 2.5h-43a2.5 2.5 0 0 1 -2.5 -2.5v0a2.5 2.5 0 0 1 2.5 -2.5Z",
    fill: "bulb",
  },
];

export const counter: Picture<SceneInk> = [
  { d: "M-46 258h450v78h-450Z", fill: "counterFront" },
  { d: "M-46 328H404V336H-46ZM-46 256H404V268H-46Z", fill: "counterTop" },
];

export const goods: Picture<SceneInk> = [
  {
    transform: "translate(42 328)",
    shapes: [
      { d: "M-15-24H15L12 0H-12Z", fill: "#C9644A" },
      { d: "M0-24H15L12 0H0Z", fill: "#A34630" },
      {
        d: "M-16 -29h32a2 2 0 0 1 2 2v3a2 2 0 0 1 -2 2h-32a2 2 0 0 1 -2 -2v-3a2 2 0 0 1 2 -2Z",
        fill: "#E08A6E",
      },
      { d: "M0-28C-1-40-7-46-17-47-17-36-11-29 0-28Z", fill: "#8FA757" },
      { d: "M0-28C0-42 6-49 17-50 17-37 11-29 0-28Z", fill: "#A9C26E" },
    ],
  },
  {
    transform: "translate(112 328)",
    shapes: [
      {
        d: "M-24.5 -12h49a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1 -2.5 2.5h-49a2.5 2.5 0 0 1 -2.5 -2.5v-7a2.5 2.5 0 0 1 2.5 -2.5Z",
        fill: "#6C9BCB",
      },
      {
        d: "M-19.5 -23h41a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1 -2.5 2.5h-41a2.5 2.5 0 0 1 -2.5 -2.5v-6a2.5 2.5 0 0 1 2.5 -2.5Z",
        fill: "#F2E3C2",
      },
      {
        d: "M-22.5 -35h39a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1 -2.5 2.5h-39a2.5 2.5 0 0 1 -2.5 -2.5v-7a2.5 2.5 0 0 1 2.5 -2.5Z",
        fill: "#BC5A7C",
      },
      { d: "M8-35h5v12H8zM-18-12h5V0h-5z", fill: "#FCCD6C" },
    ],
  },
  {
    transform: "translate(180 328)",
    shapes: [
      { d: "M0-40A20 20 0 0 0 0 0Z", fill: "#FCCD6C" },
      { d: "M0-40A20 20 0 0 1 0 0Z", fill: "#E9AF45" },
      {
        transform: "translate(-13 -33) scale(1.08)",
        shapes: [
          {
            d: "M7 5h6.3a3.3 3.3 0 0 1 0 6.8H8.5M8.5 11.8h5.6a3.6 3.6 0 0 1 0 7.2H7M8.5 5v14M10.2 2.5V5M13.4 2.5V5M10.2 19v2.5M13.4 19v2.5",
            stroke: "#5E4120",
            width: 2.6,
          },
        ],
      },
    ],
  },
  {
    transform: "translate(246 328)",
    shapes: [
      {
        d: "M17-30h6a6 6 0 0 1 6 6v5a6 6 0 0 1-6 6h-6",
        stroke: "#378486",
        width: 5,
        flat: true,
      },
      { d: "M-16-26L-28-37", stroke: "#5AAAA7", width: 6 },
      { d: "M-19-26A19 17 0 0 1 0-42V0H-12A7 7 0 0 1-19-7Z", fill: "#5AAAA7" },
      { d: "M19-26A19 17 0 0 0 0-42V0H12A7 7 0 0 0 19-7Z", fill: "#378486" },
      {
        d: "M-3.6 -44a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0Z",
        fill: "#F2E3C2",
      },
    ],
  },
  {
    transform: "translate(316 328)",
    shapes: [
      {
        transform: "translate(1 -24) rotate(10)",
        shapes: [
          { d: "M-5 8L4-12M5 8L-4-12", stroke: "#D9D4C8", width: 4 },
          {
            d: "M-13 -18a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z",
            stroke: "#BC5A7C",
            width: 4,
          },
          {
            d: "M3 -18a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z",
            stroke: "#BC5A7C",
            width: 4,
          },
        ],
      },
      { d: "M-13-22H0V0H-9A4 4 0 0 1-13-4Z", fill: "#A67DBB" },
      { d: "M13-22H0V0H9A4 4 0 0 0 13-4Z", fill: "#875F9C" },
    ],
  },
];

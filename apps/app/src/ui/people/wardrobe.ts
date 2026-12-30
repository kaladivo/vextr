import type { Shape } from "../art/shapes";

/** Names of the colours a person is drawn in. "accent" is the tone of the other leaf. */
export type Ink =
  "left" | "right" | "accent" | "trim" | "hair" | "hatDark" | "hatLight" | "hatTrim" | "face" | "fold" | "neck";

type Top = {
  readonly name: string;
  readonly ears: boolean;
  readonly behind: readonly Shape<Ink>[];
  readonly front: readonly Shape<Ink>[];
};

type Coat = {
  readonly name: string;
  /** The right leaf. Its inner edge is on x = 24, the left leaf is its mirror image. */
  readonly leaf: string;
  readonly trim: readonly Shape<Ink>[];
  /** The highest stripe, cut to the leaf. */
  readonly topStripe: string;
};

type Paper = readonly [tile: string, left: string, right: string, trim: string];

/** All shapes stand on a 48 x 48 grid. The order of every list here is part of the picture of a person, so never change it. */
export const tops: readonly Top[] = [
  {
    name: "bobble hat",
    ears: true,
    behind: [],
    front: [
      {
        d: "M14 14H16.2L15.4 19.4Q15.2 20.2 14.6 20.2ZM34 14H31.8L32.6 19.4Q32.8 20.2 33.4 20.2Z",
        fill: "hair",
      },
      {
        d: "M20.7 4.6a3.3 3.3 0 1 0 6.6 0a3.3 3.3 0 1 0 -6.6 0Z",
        fill: "hatTrim",
      },
      {
        d: "M14.2 15.5C14.2 9.6 18 6 24 6S33.8 9.6 33.8 15.5Z",
        fill: "hatLight",
      },
      {
        d: "M15.4 12.8h17.2a2.4 2.4 0 0 1 2.4 2.4v0a2.4 2.4 0 0 1 -2.4 2.4h-17.2a2.4 2.4 0 0 1 -2.4 -2.4v0a2.4 2.4 0 0 1 2.4 -2.4Z",
        fill: "hatDark",
      },
    ],
  },
  {
    name: "cap",
    ears: true,
    behind: [],
    front: [
      {
        d: "M14 14H16.2L15.4 19.4Q15.2 20.2 14.6 20.2ZM34 14H31.8L32.6 19.4Q32.8 20.2 33.4 20.2Z",
        fill: "hair",
      },
      {
        d: "M13.9 14.5C13.6 7.8 18 5 24 5S34.4 7.8 34.1 14.5Z",
        fill: "hatLight",
      },
      { d: "M25.5 5.1C31.5 5.3 34.4 8.2 34.1 14.5H26.5Z", fill: "hatTrim" },
      {
        d: "M22.7 4.8a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0Z",
        fill: "hatDark",
      },
      {
        d: "M13.8 13H33.5C38 13 41.2 14.2 41.4 15.8 41.4 16.8 40.6 17 39.6 16.8 35.5 16 30 15.8 13.8 15.8Z",
        fill: "hatDark",
      },
    ],
  },
  {
    name: "messy crop",
    ears: true,
    behind: [],
    front: [
      {
        d: "M14.5 18.6C13 13.5 13.6 10.2 15.6 8.8 15.2 7.6 15.6 6.6 16.2 5.8 17.6 6.8 18.6 6.6 19.6 5.2 20.4 4.4 21.4 3.8 22.6 3.6 22.8 4.8 23.6 5.2 25 4.6 26.6 3.8 28 3.8 29 4.2 28.8 5.4 29.4 6.2 30.8 6.2 32 6.4 32.8 7 33.2 7.8 32.4 8.8 34.8 12 33.5 18.6 32.8 16.4 32.4 15 31.6 13.6 30 14.6 28.6 14.4 27.4 13.2 25.8 14.6 23.8 14.6 22.4 13.2 21 14.6 19.2 14.6 17.8 13.4 16 14.6 15.2 16.4 14.5 18.6Z",
        fill: "hair",
      },
    ],
  },
  {
    name: "beanie",
    ears: true,
    behind: [],
    front: [
      {
        d: "M14 14H16.2L15.4 19.4Q15.2 20.2 14.6 20.2ZM34 14H31.8L32.6 19.4Q32.8 20.2 33.4 20.2Z",
        fill: "hair",
      },
      {
        d: "M14.2 14.5C13.2 7 17.5 3 23 2.8S34.8 7 33.8 14.5Z",
        fill: "hatLight",
      },
      {
        d: "M15.2 11.2h17.6a2 2 0 0 1 2 2v2.2a2 2 0 0 1 -2 2h-17.6a2 2 0 0 1 -2 -2v-2.2a2 2 0 0 1 2 -2Z",
        fill: "hatDark",
      },
      {
        d: "M27.5 12.7h2.8a0.9 0.9 0 0 1 0.9 0.9v1.4a0.9 0.9 0 0 1 -0.9 0.9h-2.8a0.9 0.9 0 0 1 -0.9 -0.9v-1.4a0.9 0.9 0 0 1 0.9 -0.9Z",
        fill: "hatTrim",
      },
    ],
  },
  {
    name: "beret",
    ears: true,
    behind: [],
    front: [
      {
        d: "M14.5 18.5C13.4 11.2 17 7.4 24 7.4S34.6 11.2 33.5 18.5C32 14.6 28.5 13.2 24 13.2S16 14.6 14.5 18.5Z",
        fill: "hair",
      },
      { d: "M25.5 4.6L26.6 2.4", stroke: "hatDark", width: 1.7 },
      {
        d: "M14 13.8C9.6 12 10.2 6.6 16.6 5 24.6 3 37.4 4.8 38.2 10 38.6 12.8 36.4 13.8 34 13.8Z",
        fill: "hatLight",
      },
      {
        d: "M13.8 12.6Q24 9.8 34.2 12.6L34 15.2Q24 12.6 14 15.2Z",
        fill: "hatDark",
      },
    ],
  },
  {
    name: "curls",
    ears: false,
    behind: [
      {
        d: "M10.4 16.5a4.2 4.2 0 1 0 8.4 0a4.2 4.2 0 1 0 -8.4 0ZM29.2 16.5a4.2 4.2 0 1 0 8.4 0a4.2 4.2 0 1 0 -8.4 0Z",
        fill: "hair",
      },
    ],
    front: [
      {
        d: "M12.5 11.2a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0ZM19 8.6a5 5 0 1 0 10 0a5 5 0 1 0 -10 0ZM26.5 11.2a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0ZM17.3 12.4a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0ZM24.4 12.4a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0Z",
        fill: "hair",
      },
    ],
  },
  {
    name: "bucket hat",
    ears: true,
    behind: [],
    front: [
      {
        d: "M14 14H16.2L15.4 19.4Q15.2 20.2 14.6 20.2ZM34 14H31.8L32.6 19.4Q32.8 20.2 33.4 20.2Z",
        fill: "hair",
      },
      {
        d: "M15.4 13L16.6 6.8Q17 4.8 19 4.8H29Q31 4.8 31.4 6.8L32.6 13Z",
        fill: "hatLight",
      },
      {
        d: "M15.2 11H32.8L38 16.8Q38.6 18.6 36.8 18.3 24 16 11.2 18.3 9.4 18.6 10 16.8Z",
        fill: "hatDark",
      },
    ],
  },
  {
    name: "helmet",
    ears: true,
    behind: [],
    front: [
      {
        d: "M14 14H16.2L15.4 19.4Q15.2 20.2 14.6 20.2ZM34 14H31.8L32.6 19.4Q32.8 20.2 33.4 20.2Z",
        fill: "hair",
      },
      {
        d: "M13 15.6C12 7.6 17 4 24 4S36 7.6 35 15.6Q24 12.4 13 15.6Z",
        fill: "hatLight",
      },
      {
        d: "M18 11.4Q18 8.2 20 6.4M24 10.8V5.9M30 11.4Q30 8.2 28 6.4",
        stroke: "hatDark",
        width: 2.2,
      },
    ],
  },
  {
    name: "earmuffs",
    ears: false,
    behind: [],
    front: [
      {
        d: "M14.5 18.5C13.4 11.2 17 7.4 24 7.4S34.6 11.2 33.5 18.5C32 14.6 28.5 13.2 24 13.2S16 14.6 14.5 18.5Z",
        fill: "hair",
      },
      {
        d: "M14 18C12.6 9 16.5 5.4 24 5.4S35.4 9 34 18",
        stroke: "hatDark",
        width: 1.8,
        flat: true,
      },
      {
        d: "M9.1 19.6a4.3 4.3 0 1 0 8.6 0a4.3 4.3 0 1 0 -8.6 0ZM30.3 19.6a4.3 4.3 0 1 0 8.6 0a4.3 4.3 0 1 0 -8.6 0Z",
        fill: "hatLight",
      },
      {
        d: "M11.5 19.6a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0ZM32.7 19.6a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0Z",
        fill: "hatTrim",
      },
    ],
  },
  {
    name: "mop",
    ears: false,
    behind: [],
    front: [
      {
        d: "M12.6 17.5C12.6 9.8 17 5.8 24 5.8S35.4 9.8 35.4 17.5C35.4 20 35 21.8 34.2 23.2 32.8 23 32.2 21.5 32.2 19.5L31.8 15.6C30 16.6 28.2 16.4 26.8 15.2 25 16.8 22.6 16.8 20.8 15.2 19.4 16.5 17.8 16.6 16.2 15.6L15.8 19.5C15.8 21.5 15.2 23 13.8 23.2 13 21.8 12.6 20 12.6 17.5Z",
        fill: "hair",
      },
    ],
  },
  {
    name: "ear-flap hat",
    ears: false,
    behind: [],
    front: [
      { d: "M14.2 23L13.6 28M33.8 23L34.4 28", stroke: "hatTrim", width: 1.7 },
      {
        d: "M13.4 13H18.6L15.6 23.2Q14.6 24.6 13.6 23.2ZM34.6 13H29.4L32.4 23.2Q33.4 24.6 34.4 23.2Z",
        fill: "hatDark",
      },
      {
        d: "M13.3 15.2C12.8 7.6 18 3.6 24 3.6S35.2 7.6 34.7 15.2Q24 12.4 13.3 15.2Z",
        fill: "hatLight",
      },
      {
        d: "M13.6 11.6L17 8.6 20.5 11.3 24 8.3 27.5 11.3 31 8.6 34.4 11.6",
        stroke: "hatTrim",
        width: 1.6,
        flat: true,
      },
    ],
  },
  {
    name: "headphones",
    ears: false,
    behind: [],
    front: [
      {
        d: "M14.5 18.5C13.4 11.2 17 7.4 24 7.4S34.6 11.2 33.5 18.5C32 14.6 28.5 13.2 24 13.2S16 14.6 14.5 18.5Z",
        fill: "hair",
      },
      {
        d: "M14 18C12.6 9 16.5 4.8 24 4.8S35.4 9 34 18",
        stroke: "hatDark",
        width: 2,
        flat: true,
      },
      {
        d: "M13.9 15.4h0a2.5 2.5 0 0 1 2.5 2.5v3.4a2.5 2.5 0 0 1 -2.5 2.5h0a2.5 2.5 0 0 1 -2.5 -2.5v-3.4a2.5 2.5 0 0 1 2.5 -2.5Z",
        fill: "hatLight",
      },
      {
        d: "M34.1 15.4h0a2.5 2.5 0 0 1 2.5 2.5v3.4a2.5 2.5 0 0 1 -2.5 2.5h0a2.5 2.5 0 0 1 -2.5 -2.5v-3.4a2.5 2.5 0 0 1 2.5 -2.5Z",
        fill: "hatLight",
      },
    ],
  },
];

export const coats: readonly Coat[] = [
  {
    name: "lapels",
    leaf: "M24 38.6L29.8 28.7C37 30.6 43.8 33 43.8 43V120H24Z",
    trim: [
      {
        d: "M24 38.6L29.8 28.7L34.4 32.2L31.3 34.2L32.6 36.2Z",
        fill: "accent",
      },
    ],
    topStripe: "M41.86 35.4L42.16 35.9L42.43 36.4L42.66 36.9L42.87 37.4H24.7L25.87 35.4Z",
  },
  {
    name: "jumper",
    leaf: "M24 38L30 28.7C37 30.6 43.8 33 43.8 43V120H24Z",
    trim: [{ d: "M24 38L30 28.7L32.7 29.5L24 42.4Z", fill: "accent" }],
    topStripe: "M41.86 35.4L42.16 35.9L42.43 36.4L42.67 36.9L42.87 37.4H24.39L25.68 35.4Z",
  },
  {
    name: "zip collar",
    leaf: "M24 34.5L28.3 28.4Q31.8 27.2 32 30.6C38 31.6 43.8 33 43.8 43V120H24Z",
    trim: [
      {
        d: "M24 34.5L28.3 28.4Q31.8 27.2 32 30.6L32.2 33.4Q28 34 24 38.5Z",
        fill: "accent",
      },
    ],
    topStripe: "M41.97 35.4L42.27 35.9L42.54 36.4L42.76 36.9L42.96 37.4H24V35.4Z",
  },
  {
    name: "hood",
    leaf: "M24 36.5Q28.6 33.5 30.6 29C37 30.6 43.8 33 43.8 43V120H24Z",
    trim: [{ d: "M28.2 35.5V42.5", stroke: "trim", width: 1.5 }],
    topStripe: "M41.88 35.4L42.18 35.9L42.44 36.4L42.67 36.9L42.88 37.4H24V36.5L24.87 35.9L25.54 35.4Z",
  },
  {
    name: "turned-up collar",
    leaf: "M24 38L31.6 26.8Q33.6 27.6 33.8 31.2C40 32.6 43.8 33 43.8 43V120H24Z",
    trim: [{ d: "M24 38L31.6 26.8Q33.6 27.6 33.8 31.2L32.6 35.4Z", fill: "accent" }],
    topStripe: "M42.37 35.4L42.63 35.9L42.85 36.4L43.03 36.9L43.19 37.4H24.41L25.76 35.4Z",
  },
];

export const papers: ReadonlyArray<{
  readonly name: string;
  readonly light: Paper;
  readonly dark: Paper;
}> = [
  {
    name: "Sky",
    light: ["#BFD3EA", "#2F5680", "#4A78AB", "#F2E3C2"],
    dark: ["#3A5674", "#6C9BCB", "#8FB9E2", "#F2E3C2"],
  },
  {
    name: "Clay",
    light: ["#F2CDBD", "#A34630", "#C9644A", "#FBE6CF"],
    dark: ["#6B3A2D", "#D27A60", "#EA9C82", "#FBE6CF"],
  },
  {
    name: "Moss",
    light: ["#D3DDB8", "#53672F", "#73893F", "#F4E9C6"],
    dark: ["#465230", "#93AB5B", "#B2C87C", "#F4E9C6"],
  },
  {
    name: "Plum",
    light: ["#DCCBE4", "#66427A", "#875F9C", "#F6DDD2"],
    dark: ["#54405F", "#A67DBB", "#C49FD6", "#F6DDD2"],
  },
  {
    name: "Pine",
    light: ["#B5DAD5", "#1F6163", "#378486", "#F5E4C0"],
    dark: ["#275354", "#5AAAA7", "#83C8C3", "#F5E4C0"],
  },
  {
    name: "Stone",
    light: ["#DCD6CA", "#5A564E", "#7C766B", "#F3DDB8"],
    dark: ["#4F4B44", "#9E978A", "#BDB6A8", "#F3DDB8"],
  },
  {
    name: "Rose",
    light: ["#F3C9D5", "#96385A", "#BC5A7C", "#FBE7D3"],
    dark: ["#653546", "#D0708F", "#E898B1", "#FBE7D3"],
  },
  {
    name: "Dusk",
    light: ["#C9CDE4", "#39406A", "#5A6394", "#F3DFC4"],
    dark: ["#3E4363", "#8A93C4", "#AEB6DE", "#F3DFC4"],
  },
];

export const hairColours: ReadonlyArray<{
  readonly name: string;
  readonly light: string;
  readonly dark: string;
}> = [
  { name: "Dark", light: "#33262A", dark: "#120E10" },
  { name: "Brown", light: "#7A4A30", dark: "#B98560" },
  { name: "Sand", light: "#D3A35C", dark: "#D9AE6C" },
  { name: "Copper", light: "#A94F2A", dark: "#DB7F52" },
];

export const fonts = {
  title: "Unbounded_700Bold",
  quietTitle: "Unbounded_600SemiBold",
  text: "SchibstedGrotesk_400Regular",
  strong: "SchibstedGrotesk_600SemiBold",
} as const;

export type Font = keyof typeof fonts;

type Role = {
  readonly font: Font;
  readonly size: number;
  readonly line: number;
  /** In em. */
  readonly tracking?: number;
  /** The largest system text scale this role follows. */
  readonly cap: number;
};

const TITLE_CAP = 1.6;
const TEXT_CAP = 2;
const FIXED_CAP = 1.3;

export const type = {
  /** Only the first page on a large screen. */
  poster: { font: "title", size: 36, line: 44, tracking: -0.03, cap: TITLE_CAP },
  display: {
    font: "title",
    size: 28,
    line: 34,
    tracking: -0.03,
    cap: TITLE_CAP,
  },
  empty: { font: "title", size: 24, line: 30, tracking: -0.02, cap: TITLE_CAP },
  heading: {
    font: "title",
    size: 22,
    line: 28,
    tracking: -0.02,
    cap: TITLE_CAP,
  },
  price: { font: "title", size: 20, line: 26, tracking: -0.02, cap: TITLE_CAP },
  page: { font: "title", size: 19, line: 26, tracking: -0.02, cap: TITLE_CAP },
  quietPage: {
    font: "quietTitle",
    size: 19,
    line: 26,
    tracking: -0.02,
    cap: TITLE_CAP,
  },
  trade: { font: "title", size: 16, line: 24, tracking: -0.02, cap: TITLE_CAP },
  detailTitle: { font: "strong", size: 18, line: 24, cap: TEXT_CAP },
  offerTitle: { font: "strong", size: 17, line: 22, cap: TEXT_CAP },
  large: { font: "text", size: 16, line: 22, cap: TEXT_CAP },
  body: { font: "text", size: 15, line: 20, cap: TEXT_CAP },
  meta: { font: "text", size: 13, line: 18, cap: TEXT_CAP },
  time: { font: "text", size: 12, line: 16, cap: TEXT_CAP },
  tab: { font: "strong", size: 12, line: 16, cap: FIXED_CAP },
  badge: { font: "strong", size: 11, line: 18, cap: FIXED_CAP },
} as const satisfies Record<string, Role>;

export type TypeRole = keyof typeof type;
export { FIXED_CAP };

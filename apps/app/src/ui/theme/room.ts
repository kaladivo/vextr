import { createContext, use } from "react";
import { useWindowDimensions } from "react-native";
import { useTextScale } from "./textScale";

/** The lists that can stand beside a detail. */
export type ListName = "market" | "my-offers" | "chats" | "people" | "account";

const MARGIN = 16;
const BODY_SIZE = 15;
const MAX_FRAME = 1920;
const MAX_ALONE = 560;

const listWidths = {
  small: { market: 320, "my-offers": 320, chats: 320, people: 320, account: 320 },
  medium: { market: 432, "my-offers": 432, chats: 320, people: 344, account: 344 },
  large: { market: 832, "my-offers": 832, chats: 400, people: 400, account: 400 },
} as const;

/** Rail, list and detail, from the first table of SPEC-DESKTOP.md. Only the frame asks for it. */
export const useFrame = () => {
  const window = useWindowDimensions();
  const width = Math.min(window.width, MAX_FRAME);
  const rail = width < 600 ? 0 : width < 1280 ? 72 : 216;
  const main = width - rail;
  const beside = listWidths[width < 1280 ? "small" : width < 1680 ? "medium" : "large"];
  return {
    width,
    rail,
    /** What is left of the rail. */
    main,
    /** Beside a detail. */
    listWidth: (list: ListName) => beside[list],
    /** With nothing beside it. */
    aloneWidth: rail === 0 ? main : Math.min(main, MAX_ALONE),
  };
};

export type Pane = {
  /** With its margins. */
  readonly width: number;
  /** The left margin. A detail beside its list has only half of it, because the list has one already. */
  readonly left: number;
  readonly right: number;
  /** Nothing stands beside it. */
  readonly isAlone: boolean;
  /** It holds a list, which uses all of the width. */
  readonly isList: boolean;
};

export const PaneContext = createContext<Pane | null>(null);

/** The column this screen is in: the whole phone, a list, a detail or a dialog. Ask it for limits, never the window. */
export const usePane = (): Pane => {
  const { width } = useWindowDimensions();
  return use(PaneContext) ?? { width, left: MARGIN, right: MARGIN, isAlone: true, isList: false };
};

/** Everything else that depends on the size of the window. */
export const useRoom = () => {
  const { width, height } = useWindowDimensions();
  const pane = usePane();
  const scale = useTextScale();
  const hasRail = width >= 600;
  // On a phone the limits count letters, not points, so a small phone and large text get the same answer.
  const heightInEm = height / (BODY_SIZE * scale);
  return {
    /** List and detail stand side by side. */
    isWide: width >= 768,
    /** The rail is there, so there is no tab bar, no floating button and no photo in the header. Sheets are dialogs. */
    hasRail,
    /** A browser zoomed to 200 %: no pictures, lower titles, and buttons beside each other. */
    isLow: hasRail && height < 480,
    /** Pictures get lower and long blocks fold. */
    isShort: hasRail ? height < 720 : heightInEm < 52,
    /** No room for a picture that only decorates. */
    hidesArt: hasRail ? height < 480 : heightInEm < 36,
    /** About 140 % text on a phone: one column, and the New offer button is round. */
    isNarrow: pane.width / (BODY_SIZE * scale) < 18,
  };
};

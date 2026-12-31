import { createContext, type ReactNode, use } from "react";
import { type Colours, colours, type Mode, sheetColours } from "./colours";

export type { Colour, Colours, Mode } from "./colours";
export { type ListName, type Pane, PaneContext, useFrame, usePane, useRoom } from "./room";
export { useTextScale } from "./textScale";

type Theme = { readonly mode: Mode; readonly colours: Colours };

const themes = {
  light: { mode: "light", colours: colours.light },
  dark: { mode: "dark", colours: colours.dark },
} as const;

const sheetThemes = {
  light: { mode: "light", colours: sheetColours.light },
  dark: { mode: "dark", colours: sheetColours.dark },
} as const;

const ThemeContext = createContext<Theme>(themes.light);

type Props = { readonly children: ReactNode };

export function ThemeProvider({ mode, children }: Props & { readonly mode: Mode }) {
  return <ThemeContext value={themes[mode]}>{children}</ThemeContext>;
}

/** Everything inside uses the colours of a sheet. */
export function SheetTheme({ children }: Props) {
  return <ThemeContext value={sheetThemes[useMode()]}>{children}</ThemeContext>;
}

export const useMode = () => use(ThemeContext).mode;
export const useColours = () => use(ThemeContext).colours;

export const space = {
  margin: 16,
  card: 14,
  gap: 10,
  tight: 8,
  /** Between a bar and what scrolls past it, as between joined rows, because both often have the same colour. */
  seam: 2,
} as const;

export const radius = {
  sheet: 32,
  art: 28,
  card: 22,
  button: 18,
  small: 14,
  tag: 9,
  joined: 6,
} as const;

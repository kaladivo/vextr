export type Mode = "light" | "dark";

const light = {
  page: "#FFFFFF",
  tile: "#F4F4F1",
  raised: "#E8E8E4",
  raisedOver: "#DCDCD6",
  /** Under the mouse on anything without a background of its own. */
  over: "rgba(20,20,20,0.05)",
  art: "#E6E6E1",
  ink: "#141414",
  inkOver: "#33322F",
  ink2: "#5A5A56",
  act: "#FCCD6C",
  actOver: "#F5C056",
  onact: "#141414",
  soft: "#FDE7BE",
  onsoft: "#141414",
  onsoft2: "#5C4A22",
  has: "#E39B78",
  wants: "#8CC3BE",
  ontag: "#141414",
  ok: "#1D6A43",
  warn: "#8A4B00",
  bad: "#B0281E",
  scene: "#DED6C4",
  scrim: "rgba(10,10,10,0.62)",
};

export type Colours = typeof light;
export type Colour = keyof Colours;

const dark: Colours = {
  page: "#0A0A0A",
  tile: "#1D1D1C",
  raised: "#2D2D2B",
  raisedOver: "#3E3E3B",
  over: "rgba(247,247,244,0.08)",
  art: "#2D2D2B",
  ink: "#F7F7F4",
  inkOver: "#DCDCD6",
  ink2: "#B7B7B1",
  act: "#FCCD6C",
  actOver: "#FFDC93",
  onact: "#141414",
  soft: "#4A3A19",
  onsoft: "#FFF1D4",
  onsoft2: "#E8CF9B",
  has: "#E39B78",
  wants: "#8CC3BE",
  ontag: "#141414",
  ok: "#7FD6A4",
  warn: "#FFBE73",
  bad: "#FF9C90",
  scene: "#171614",
  scrim: "rgba(10,10,10,0.62)",
};

export const colours: Readonly<Record<Mode, Colours>> = { light, dark };

/** In dark a sheet is one step lighter than the page below it, or its edge would disappear. */
export const sheetColours: Readonly<Record<Mode, Colours>> = {
  light,
  dark: {
    ...dark,
    page: "#1D1D1C",
    tile: "#2D2D2B",
    raised: "#3E3E3B",
    raisedOver: "#4F4F4B",
    art: "#2D2D2B",
  },
};

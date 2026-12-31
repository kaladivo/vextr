import { fonts } from "./type";

/** Latin letters only, cut from the static files of Google Fonts. The licences are next to them. */
export const fontFiles = {
  [fonts.title]: require("../../../assets/fonts/Unbounded_700Bold.ttf"),
  [fonts.quietTitle]: require("../../../assets/fonts/Unbounded_600SemiBold.ttf"),
  [fonts.text]: require("../../../assets/fonts/SchibstedGrotesk_400Regular.ttf"),
  [fonts.strong]: require("../../../assets/fonts/SchibstedGrotesk_600SemiBold.ttf"),
};

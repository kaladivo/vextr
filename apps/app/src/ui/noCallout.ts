import { Platform } from "react-native";

/**
 * A finger that rests on a link or a picture does not open the menu of iOS. A gesture detector clears it on its own
 * view, so it belongs around or inside of that.
 */
export const noCallout = Platform.select({ web: { WebkitTouchCallout: "none" } as object });

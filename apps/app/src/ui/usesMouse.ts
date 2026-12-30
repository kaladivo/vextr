import { Platform } from "react-native";

/** A pointer that can hover. Buttons may wait for it, and "tap" reads as "click". */
export const usesMouse = Platform.OS === "web" && matchMedia("(hover: hover)").matches;

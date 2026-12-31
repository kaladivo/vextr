import { Platform } from "react-native";
import { useColours } from "./theme";

const QUARTER = "40";

export const useInputColours = () => {
  const { ink, ink2 } = useColours();
  return {
    placeholderTextColor: ink2,
    // iOS makes the selection lighter by itself, Android would hide the text under it.
    selectionColor: Platform.OS === "android" ? ink + QUARTER : ink,
    selectionHandleColor: ink,
    cursorColor: ink,
  };
};

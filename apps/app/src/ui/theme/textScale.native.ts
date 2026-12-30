import { useWindowDimensions } from "react-native";

export const useTextScale = () => useWindowDimensions().fontScale;

export const scalesItself = true;

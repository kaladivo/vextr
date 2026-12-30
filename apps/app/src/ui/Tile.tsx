import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";
import { radius, useColours } from "./theme";

/** A flat card. Rows inside use `background="none"`. */
export function Tile({ children, style }: { readonly children: ReactNode; readonly style?: StyleProp<ViewStyle> }) {
  const colours = useColours();
  return <View style={[{ backgroundColor: colours.tile, borderRadius: radius.card }, style]}>{children}</View>;
}

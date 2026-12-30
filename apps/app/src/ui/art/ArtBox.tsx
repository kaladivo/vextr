import type { ReactNode } from "react";
import { type DimensionValue, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { radius, useColours, useRoom } from "../theme";

/** The rounded box around every picture. It cuts off what is outside. */
export function ArtBox({
  height,
  children,
  background = "art",
  decorates = true,
  style,
}: {
  readonly height: DimensionValue;
  readonly children: ReactNode;
  readonly background?: "art" | "scene";
  /** Goes away when large text needs the room. Set it to false when the picture is the message. */
  readonly decorates?: boolean;
  readonly style?: StyleProp<ViewStyle>;
}) {
  const colours = useColours();
  const { hidesArt } = useRoom();
  if (decorates && hidesArt) return null;
  return <View style={[styles.box, { height, backgroundColor: colours[background] }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  box: { width: "100%", borderRadius: radius.art, overflow: "hidden", alignItems: "center", flexShrink: 0 },
});

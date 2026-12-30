import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

/** Two columns where a page has 660 or more, one below the other where it has less. */
export function Columns({
  children,
  rowGap = 0,
}: {
  readonly children: readonly [ReactNode, ReactNode];
  /** Between them when they are below each other. */
  readonly rowGap?: number;
}) {
  return (
    <View style={[styles.columns, { rowGap }]}>
      <View style={styles.column}>{children[0]}</View>
      <View style={styles.column}>{children[1]}</View>
    </View>
  );
}

/** A page with two columns next to a list, or alone in the window. */
export const TWO_COLUMNS = 880;

const styles = StyleSheet.create({
  columns: { flexDirection: "row", flexWrap: "wrap", columnGap: 20 },
  column: { flexGrow: 1, flexShrink: 1, flexBasis: 304, minWidth: 0, maxWidth: "100%" },
});

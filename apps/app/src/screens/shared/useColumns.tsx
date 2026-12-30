import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { space, usePane } from "@/ui/theme";

const TWO_COLUMNS_FROM = 800;

/** A very wide window shows more cards, not wider ones. */
export const useColumns = () => (usePane().width >= TWO_COLUMNS_FROM ? 2 : 1);

/** One place of a grid. Half of the gap is on each side, so the list has that much less margin. */
export function Cell({ columns, children }: { readonly columns: number; readonly children: ReactNode }) {
  return columns === 1 ? children : <View style={styles.cell}>{children}</View>;
}

export const listMargin = (columns: number) => (columns === 1 ? space.margin : space.margin - space.gap / 2);

const styles = StyleSheet.create({ cell: { paddingHorizontal: space.gap / 2 } });

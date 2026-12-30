import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

/** A name and its state in one line. The state goes below when the text is large, so that a number never breaks. */
export function Spread({ children }: { readonly children: ReactNode }) {
  return <View style={styles.spread}>{children}</View>;
}

const styles = StyleSheet.create({
  spread: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 12,
  },
});

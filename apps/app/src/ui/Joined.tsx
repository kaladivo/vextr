import { Children, createContext, type ReactNode, use } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { radius, useRoom } from "./theme";

type Corners = {
  readonly topLeft: boolean;
  readonly topRight: boolean;
  readonly bottomLeft: boolean;
  readonly bottomRight: boolean;
};

const single: Corners = { topLeft: true, topRight: true, bottomLeft: true, bottomRight: true };

const CornersContext = createContext<Corners>(single);

/** Outer corners are round, the corners between two rows are not. */
export const useCorners = (): ViewStyle => {
  const corners = use(CornersContext);
  const size = (outer: boolean) => (outer ? radius.card : radius.joined);
  return {
    borderTopLeftRadius: size(corners.topLeft),
    borderTopRightRadius: size(corners.topRight),
    borderBottomLeftRadius: size(corners.bottomLeft),
    borderBottomRightRadius: size(corners.bottomRight),
  };
};

/** For a sheet, which is no part of the row that opened it. */
export function OwnCorners({ children }: { readonly children: ReactNode }) {
  return <CornersContext value={single}>{children}</CornersContext>;
}

/** Rows that belong together, 2 pt apart. Every child is one row: Row, Field or another Joined. */
export function Joined({
  children,
  sideBySide: wantsSideBySide = false,
}: {
  readonly children: ReactNode;
  /** Large text puts them below each other again. */
  readonly sideBySide?: boolean;
}) {
  const outer = use(CornersContext);
  const { isNarrow } = useRoom();
  const sideBySide = wantsSideBySide && !isNarrow;
  const rows = Children.toArray(children);
  return (
    <View style={[styles.joined, sideBySide && styles.sideBySide]}>
      {rows.map((row, index) => {
        const first = index === 0;
        const last = index === rows.length - 1;
        const corners: Corners = sideBySide
          ? {
              topLeft: outer.topLeft && first,
              bottomLeft: outer.bottomLeft && first,
              topRight: outer.topRight && last,
              bottomRight: outer.bottomRight && last,
            }
          : {
              topLeft: outer.topLeft && first,
              topRight: outer.topRight && first,
              bottomLeft: outer.bottomLeft && last,
              bottomRight: outer.bottomRight && last,
            };
        return (
          <CornersContext key={index} value={corners}>
            {sideBySide ? <View style={styles.half}>{row}</View> : row}
          </CornersContext>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  joined: { gap: 2 },
  sideBySide: { flexDirection: "row" },
  half: { flex: 1 },
});

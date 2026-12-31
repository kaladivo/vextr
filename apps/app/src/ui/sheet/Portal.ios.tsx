import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { FullWindowOverlay } from "react-native-screens";

type Props = { readonly children: ReactNode; readonly onRequestClose: () => void };

/** A window over all screens, also over presented ones. */
export function Portal({ children }: Props) {
  return (
    <FullWindowOverlay>
      <GestureHandlerRootView style={styles.fill}>{children}</GestureHandlerRootView>
    </FullWindowOverlay>
  );
}

/** The route is presented over the screen below it already. */
export function RoutePortal({ children }: Props) {
  return <View style={styles.fill}>{children}</View>;
}

export function PortalHost({ children }: { readonly children: ReactNode }) {
  return children;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });

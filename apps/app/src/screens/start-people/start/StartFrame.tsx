import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Stall } from "@/ui/art/Scene";
import { Screen } from "@/ui/Screen";
import { useRoom } from "@/ui/theme";

const LARGE_ART = 1000;

/** The pages before there is an account. On a wide screen the text stands left of the market stall. */
export function StartFrame({
  header,
  children,
  footer,
}: {
  readonly header?: ReactNode;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}) {
  const { isWide, hidesArt } = useRoom();
  const { width } = useWindowDimensions();
  if (!isWide)
    return (
      <Screen header={header} footer={footer}>
        {children}
      </Screen>
    );
  return (
    <View style={styles.window}>
      <View style={[styles.text, hidesArt && styles.alone]}>
        <Screen centred maxWidth={496} header={header} footer={footer}>
          {children}
        </Screen>
      </View>
      {!hidesArt && (
        <View style={styles.art}>
          <Stall scene="welcome" isTwice={width >= LARGE_ART} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  window: { flex: 1, flexDirection: "row", width: "100%", maxWidth: 1440, alignSelf: "center" },
  text: { flexGrow: 0, flexShrink: 0, flexBasis: "44%", paddingHorizontal: 24 },
  alone: { flexBasis: "100%" },
  art: { flex: 1, minWidth: 0, justifyContent: "center", paddingRight: 24 },
});

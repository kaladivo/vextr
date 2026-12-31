import { type ReactNode, useRef, useState } from "react";
import { ScrollView, type ScrollViewInstance, StyleSheet, View } from "react-native";
import { IconButton } from "@/ui/IconButton";
import { space } from "@/ui/theme";
import { useI18n } from "@/i18n";

/** One line of chips. A mouse cannot swipe, so a button brings the ones that do not fit, and then the first ones. */
export function KindsWithArrow({ children }: { readonly children: ReactNode }) {
  const { t } = useI18n();
  const strip = useRef<ScrollViewInstance>(null);
  const [isAtStart, setIsAtStart] = useState(true);
  return (
    <View style={styles.line}>
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => setIsAtStart(nativeEvent.contentOffset.x < 8)}
        contentContainerStyle={styles.chips}
      >
        {children}
      </ScrollView>
      <IconButton
        icon={isAtStart ? "next" : "back"}
        background="tile"
        size={20}
        label={isAtStart ? t("offerDetail.connection.showMore", { count: 3 }) : t("common.a11y.back")}
        onPress={() => (isAtStart ? strip.current?.scrollToEnd() : strip.current?.scrollTo({ x: 0 }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: space.seam, paddingRight: space.margin, paddingBottom: 4 },
  chips: { gap: 8, paddingLeft: space.margin, paddingRight: 8 - space.seam, paddingVertical: 4 },
});

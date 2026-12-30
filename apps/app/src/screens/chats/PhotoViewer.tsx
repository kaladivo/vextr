import { Image } from "expo-image";
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "@/i18n";
import { IconButton } from "@/ui/IconButton";

/** One photo as large as the screen. Two fingers zoom on iPhone. */
export function PhotoViewer({
  uri,
  label,
  onClose,
}: {
  readonly uri: string | null;
  readonly label: string;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  if (uri === null) return null;
  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.page}>
        <ScrollView maximumZoomScale={4} centerContent bouncesZoom showsVerticalScrollIndicator={false}>
          <Pressable onPress={onClose} accessible={false} tabIndex={-1}>
            <Image
              source={{ uri }}
              accessibilityLabel={label}
              alt={label}
              contentFit="contain"
              style={{ width, height }}
            />
          </Pressable>
        </ScrollView>
        <View style={[styles.close, { top: insets.top + 8 }]}>
          <IconButton icon="close" background="page" label={t("common.actions.close")} onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#000000" },
  close: { position: "absolute", right: 16 },
});

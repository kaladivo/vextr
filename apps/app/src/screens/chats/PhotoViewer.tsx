import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "@/i18n";
import { type Photo, usePhoto } from "@/model";
import { fit } from "@/screens/shared/photos/fit";
import { LightStatusBar } from "@/screens/shared/photos/LightStatusBar";
import { SwipeToClose } from "@/screens/shared/photos/SwipeToClose";
import { ZoomablePhoto } from "@/screens/shared/photos/ZoomablePhoto";
import { IconButton } from "@/ui/IconButton";
import { Portal } from "@/ui/sheet/Portal";
import { ThemeProvider } from "@/ui/theme";
import { usesMouse } from "@/ui/usesMouse";

type Props = { readonly photo: Photo; readonly onClose: () => void };

/** One photo of a chat over everything else, dark in both themes. */
export function PhotoViewer({ photo, onClose }: Props) {
  return (
    <>
      <LightStatusBar />
      <Portal onRequestClose={onClose}>
        <ThemeProvider mode="dark">
          <Viewer photo={photo} onClose={onClose} />
        </ThemeProvider>
      </Portal>
    </>
  );
}

function Viewer({ photo, onClose }: Props) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [isZoomed, setIsZoomed] = useState(false);
  const loaded = usePhoto(photo);
  return (
    <SwipeToClose enabled={!isZoomed} onClose={onClose}>
      <Pressable
        accessible={false}
        tabIndex={-1}
        onPress={usesMouse ? onClose : undefined}
        style={styles.page}
      >
        <Pressable accessible={false} tabIndex={-1} onPress={() => {}}>
          <ZoomablePhoto
            uri={loaded.state === "ready" ? loaded.uri : null}
            blurhash={photo.blurhash}
            label={t("chats.reveal.fields.photo")}
            onZoom={setIsZoomed}
            {...fit(photo, window)}
          />
        </Pressable>
      </Pressable>
      <View style={[styles.close, { top: insets.top + 12 }]}>
        <IconButton icon="close" background="tile" label={t("common.actions.close")} onPress={onClose} />
      </View>
    </SwipeToClose>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center" },
  close: { position: "absolute", right: 20 },
});

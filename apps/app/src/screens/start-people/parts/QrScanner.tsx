import "./prepareScanner";
import { CameraView } from "expo-camera";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { useColours } from "@/ui/theme";

/** The camera in the same square as a QR code. `onRead` gets every code, also the same one again. */
export function QrScanner({
  onRead,
  onMissing,
  isPaused,
}: {
  readonly onRead: (text: string) => void;
  /** There is no camera, or it does not start. */
  readonly onMissing: () => void;
  readonly isPaused: boolean;
}) {
  const { t } = useI18n();
  const colours = useColours();
  return (
    <View role="img" aria-label={t("common.a11y.scanQr")} style={[styles.square, { backgroundColor: colours.raised }]}>
      <CameraView
        style={styles.camera}
        barcodeScannerSettings={qrOnly}
        onBarcodeScanned={isPaused ? undefined : ({ data }) => onRead(data)}
        onMountError={onMissing}
      />
    </View>
  );
}

const qrOnly = { barcodeTypes: ["qr" as const] };

const styles = StyleSheet.create({
  square: { width: 264, height: 264, borderRadius: 20, overflow: "hidden" },
  camera: { flex: 1 },
});

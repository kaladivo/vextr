import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, useCamera } from "@/model";
import { Button } from "@/ui/Button";
import { ErrorLine } from "@/ui/Notes";
import { Text } from "@/ui/Text";
import { usesMouse } from "@/ui/usesMouse";
import { Tile } from "@/ui/Tile";
import { QrScanner } from "../parts/QrScanner";

/** Scans until something useful is read. A wrong code says so and the camera goes on. */
export function ScanPanel({
  onRead,
  onLink,
  isPaused,
  problem,
}: {
  readonly onRead: (text: string) => void;
  readonly onLink: () => void;
  readonly isPaused: boolean;
  readonly problem: string | null;
}) {
  const { t } = useI18n();
  const access = useCamera();
  const [isMissing, setIsMissing] = useState(false);
  const canScan = access === "allowed" && !isMissing;
  return (
    <Tile style={styles.tile}>
      {canScan && <QrScanner onRead={onRead} onMissing={() => setIsMissing(true)} isPaused={isPaused} />}
      {access === "not asked" && !isMissing && (
        <Button icon="camera" label={t("common.a11y.scanQr")} onPress={() => void model.app.askForCamera()} />
      )}
      {access === "denied" || isMissing ? (
        <>
          <Text centred style={styles.words}>
            {t(usesMouse || isMissing ? "bringPeople.qr.noCamera" : "bringPeople.qr.cameraDenied")}
          </Text>
          {!usesMouse && !isMissing && (
            <Button
              small
              kind="raised"
              label={t("common.actions.openSettings")}
              onPress={model.app.openSystemSettings}
            />
          )}
          <Button small kind="raised" label={t("bringPeople.qr.haveLink")} onPress={onLink} />
        </>
      ) : (
        <Text colour="ink2" centred style={styles.words}>
          {t("bringPeople.qr.scanPrompt")}
        </Text>
      )}
      {problem && (
        <View style={styles.words}>
          <ErrorLine>{problem}</ErrorLine>
        </View>
      )}
    </Tile>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: "center", justifyContent: "center", minHeight: 200, padding: 16, gap: 12 },
  words: { maxWidth: 300 },
});

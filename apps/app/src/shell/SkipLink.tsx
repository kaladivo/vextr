import { StyleSheet } from "react-native";
import { useI18n } from "@/i18n";
import { Button } from "@/ui/Button";

/** The first stop of the Tab key, which jumps over the rail. It shows only while it has the focus. */
export function SkipLink({ onPress }: { readonly onPress: () => void }) {
  const { t } = useI18n();
  return (
    <Button
      kind="ink"
      small
      label={t("common.a11y.skipToContent")}
      onPress={onPress}
      style={styles.link}
      testID="skip"
    />
  );
}

const styles = StyleSheet.create({ link: { position: "absolute", top: 8, left: 8, zIndex: 1 } });

import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { LogoMark } from "@/ui/Logo";
import { Text } from "@/ui/Text";
import { useColours } from "@/ui/theme";
import { usePageStyle } from "./usePageStyle";

const LONG = 2000;

/** While the fonts and the data open. The first page of the web app shows the same logo at the same place. */
export function Opening() {
  const { t, language } = useI18n();
  const colours = useColours();
  const [isLong, setIsLong] = useState(false);
  usePageStyle(language);
  useEffect(() => {
    const timer = setTimeout(() => setIsLong(true), LONG);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={[styles.page, { backgroundColor: colours.page }]}>
      <LogoMark size={64} />
      <View style={styles.words} role="status">
        {isLong && (
          <Text colour="ink2" centred>
            {t("everywhere.opening")}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center" },
  words: { position: "absolute", top: "50%", paddingTop: 56, paddingHorizontal: 32 },
});

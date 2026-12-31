import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { Icon } from "@/ui/Icon";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";

const ITEMS = ["illegal", "weaponsDrugs", "sexual", "children", "harassment", "scams"] as const;

/** What has no place here, and what happens with it. */
export function Rules() {
  const { t } = useI18n();
  return (
    <View style={styles.rules}>
      <Tile style={styles.items}>
        {ITEMS.map((item) => (
          <View key={item} style={styles.item}>
            <Icon name="close" size={20} colour="ink2" />
            <Text strong style={styles.text}>
              {t(`start.rules.items.${item}`)}
            </Text>
          </View>
        ))}
      </Tile>
      <Text colour="ink2">{t("start.rules.noTolerance")}</Text>
      <Text strong>{t("start.rules.age")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rules: { gap: 12, paddingHorizontal: 4, paddingBottom: 16 },
  items: { paddingVertical: 12, paddingHorizontal: 14, gap: 10 },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  text: { flex: 1, minWidth: 0 },
});

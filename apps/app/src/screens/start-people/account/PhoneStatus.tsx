import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { Icon } from "@/ui/Icon";
import { Text } from "@/ui/Text";

export function PhoneStatus({ verified }: { readonly verified: boolean }) {
  const { t } = useI18n();
  const colour = verified ? "ok" : "warn";
  return (
    <View style={styles.status}>
      <Icon name={verified ? "check" : "alert"} size={16} colour={colour} />
      <Text variant="meta" strong colour={colour}>
        {t(verified ? "account.me.verified" : "account.me.unverified")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ status: { flexDirection: "row", alignItems: "center", gap: 5 } });

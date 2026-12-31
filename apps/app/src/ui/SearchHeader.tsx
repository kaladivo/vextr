import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { SearchField } from "./Field";
import { IconButton } from "./IconButton";
import { useIsInFront } from "./sheet/removal";
import { useAndroidBack } from "./useAndroidBack";

/** Takes the place of the title on a phone while you search in one of the main lists. */
export function SearchHeader({
  label,
  value,
  onChange,
  onClose,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  useAndroidBack(onClose, useIsInFront());
  return (
    <View style={styles.header}>
      <IconButton icon="back" label={t("common.actions.back")} onPress={onClose} />
      <View style={styles.field}>
        <SearchField
          label={label}
          clearLabel={t("common.a11y.clearSearch")}
          value={value}
          onChange={onChange}
          autoFocus
          onKeyPress={({ nativeEvent }) => {
            if (nativeEvent.key === "Escape") onClose();
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 8,
    paddingRight: 16,
    paddingTop: 4,
    paddingBottom: 8,
  },
  field: { flex: 1 },
});

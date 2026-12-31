import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { IconButton } from "@/ui/IconButton";
import { Text } from "@/ui/Text";
import { radius, useColours, useRoom } from "@/ui/theme";

/** Who or what the page is about: in the middle on a phone, in one line on a wide screen. */
export function DetailHead({
  picture,
  name,
  note,
  onEdit,
  editLabel,
}: {
  /** 94 high. */
  readonly picture: ReactNode;
  readonly name: string;
  readonly note?: string;
  readonly onEdit?: () => void;
  readonly editLabel?: string;
}) {
  const colours = useColours();
  const { isWide } = useRoom();
  return (
    <View style={isWide ? [styles.wide, { backgroundColor: colours.art }] : styles.narrow}>
      {picture}
      <View style={isWide ? styles.words : styles.centredWords}>
        <Text variant="empty" level={1} centred={!isWide}>
          {name}
        </Text>
        {note !== undefined && (
          <Text colour={isWide ? "ink" : "ink2"} centred={!isWide}>
            {note}
          </Text>
        )}
      </View>
      {isWide && onEdit && <IconButton icon="edit" label={editLabel ?? ""} background="page" onPress={onEdit} />}
    </View>
  );
}

const styles = StyleSheet.create({
  narrow: { alignItems: "center", gap: 14, paddingTop: 4, paddingBottom: 20 },
  centredWords: { gap: 2 },
  wide: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    padding: 24,
    marginBottom: 20,
    borderRadius: radius.art,
  },
  words: { flex: 1, minWidth: 0, gap: 2 },
});

import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { SwitchRow } from "@/ui/Row";
import { Sheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { useColours } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { closeShortcuts, useShortcutsOpen } from "./shortcutList";
import { singleKeys } from "./singleKeys";

/** Every shortcut, and the switch for those of one letter. */
export function Shortcuts() {
  const { t } = useI18n();
  const isOpen = useShortcutsOpen();
  const areOn = singleKeys.useAreOn();
  const shortcuts: ReadonlyArray<readonly [name: string, ...keys: string[]]> = [
    [t("common.actions.search"), "/"],
    [t("market.newOffer"), "N"],
    [t("market.filters.title"), "F"],
    [t("nav.market"), "M"],
    [t("nav.chats"), "C"],
    [t("nav.people"), "P"],
    [t("everywhere.shortcuts.moveInList"), "↑", "↓"],
    [t("common.a11y.sendMessage"), "Enter"],
    [t("everywhere.shortcuts.newLine"), "Shift", "Enter"],
    [t("common.actions.close"), "Esc"],
    [t("everywhere.shortcuts.title"), "?"],
  ];
  return (
    <Sheet open={isOpen} onClose={closeShortcuts} title={t("everywhere.shortcuts.title")} width={440}>
      <Tile style={styles.list}>
        {shortcuts.map(([name, ...keys]) => (
          <View key={name} style={styles.shortcut}>
            <Text style={styles.name}>{name}</Text>
            {keys.map((key) => (
              <Key key={key}>{key}</Key>
            ))}
          </View>
        ))}
      </Tile>
      <Tile style={styles.switch}>
        <SwitchRow
          background="none"
          title={t("everywhere.shortcuts.singleKey")}
          on={areOn}
          onChange={singleKeys.turn}
        />
      </Tile>
    </Sheet>
  );
}

function Key({ children }: { readonly children: string }) {
  const colours = useColours();
  return (
    <View style={[styles.key, { backgroundColor: colours.raised }]}>
      <Text variant="meta" strong>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingVertical: 6 },
  shortcut: { minHeight: 38, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 16 },
  name: { flex: 1 },
  key: { minWidth: 24, minHeight: 24, borderRadius: 7, paddingVertical: 3, paddingHorizontal: 7, alignItems: "center" },
  switch: { marginTop: 10 },
});

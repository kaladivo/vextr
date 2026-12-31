import { useI18n } from "@/i18n";
import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { STARTS_AGAIN } from "@/screens/shared/useListTop";
import { listKeyboard } from "@/ui/keyboard";
import { Screen, UNDER_HEADER } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { space, useRoom } from "@/ui/theme";
import { TWO_COLUMNS } from "./Columns";

/** People to choose from. On a wide screen everything but the list stands still on the left. */
export function PickPeople<Person extends { readonly id: string }>({
  header,
  intro,
  search,
  status,
  button,
  people,
  renderPerson,
}: {
  readonly header: ReactNode;
  readonly intro: ReactNode;
  readonly search: ReactNode;
  /** How many are chosen. */
  readonly status: ReactNode;
  readonly button: ReactNode;
  readonly people: readonly Person[];
  readonly renderPerson: ListRenderItem<Person>;
}) {
  const { t } = useI18n();
  const { isWide } = useRoom();
  const list = (
    <FlashList
      data={people}
      renderItem={renderPerson}
      keyExtractor={idOf}
      maintainVisibleContentPosition={STARTS_AGAIN}
      ListHeaderComponent={
        isWide ? null : (
          <>
            {intro}
            {search}
            {status}
          </>
        )
      }
      ListEmptyComponent={
        <Text colour="ink2" style={styles.empty}>
          {t("people.noMatch")}
        </Text>
      }
      keyboardShouldPersistTaps="handled"
      {...listKeyboard}
      contentContainerStyle={styles.list}
    />
  );
  return (
    <Screen scrolls={false} maxWidth={TWO_COLUMNS} header={header} footer={isWide ? undefined : button}>
      {isWide ? (
        <View style={styles.columns}>
          <View style={styles.left}>
            {intro}
            {status}
            {button}
          </View>
          <View style={styles.right}>
            <View style={styles.search}>{search}</View>
            {list}
          </View>
        </View>
      ) : (
        list
      )}
    </Screen>
  );
}

const idOf = ({ id }: { readonly id: string }) => id;

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingTop: UNDER_HEADER, paddingBottom: 22 },
  empty: { paddingVertical: 16, paddingHorizontal: 4 },
  columns: { flex: 1, flexDirection: "row", gap: 16 },
  left: { flexGrow: 0, flexShrink: 1, flexBasis: 356, minWidth: 260, paddingTop: UNDER_HEADER, paddingLeft: 16, gap: 8 },
  right: { flex: 1, minWidth: 0, paddingTop: UNDER_HEADER },
  search: { paddingHorizontal: 16, paddingBottom: space.seam },
});

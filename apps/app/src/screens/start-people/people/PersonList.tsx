import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { useGoBack } from "@/shell/navigation";
import { SearchField } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { listKeyboard } from "@/ui/keyboard";
import { Screen, UNDER_HEADER } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { usePane } from "@/ui/theme";

const idOf = ({ id }: { readonly id: string }) => id;

/** Everybody of one kind, with a search that stays in view. */
export function PersonList<Person extends { readonly id: string }>({
  title,
  searchLabel,
  search,
  onSearch,
  persons,
  renderPerson,
  children,
}: {
  readonly title: string;
  readonly searchLabel: string;
  readonly search: string;
  readonly onSearch: (search: string) => void;
  /** Who matches the search. */
  readonly persons: readonly Person[];
  readonly renderPerson: ListRenderItem<Person>;
  /** Above the first person. */
  readonly children?: ReactNode;
}) {
  const { t } = useI18n();
  const { left, right } = usePane();
  const goBack = useGoBack("/people");
  const margins = { paddingLeft: left, paddingRight: right };
  return (
    <Screen
      scrolls={false}
      header={
        <>
          <BackHeader title={title} onBack={goBack} />
          <View style={[styles.search, margins]}>
            <SearchField
              label={searchLabel}
              clearLabel={t("common.a11y.clearSearch")}
              value={search}
              onChange={onSearch}
            />
          </View>
        </>
      }
    >
      <FlashList
        data={persons}
        renderItem={renderPerson}
        keyExtractor={idOf}
        ListHeaderComponent={search === "" ? <View style={styles.above}>{children}</View> : null}
        ListEmptyComponent={
          <Text colour="ink2" style={styles.nobody}>
            {t(search === "" ? "people.nobodyYet" : "people.noMatch")}
          </Text>
        }
        keyboardShouldPersistTaps="handled"
        {...listKeyboard}
        contentContainerStyle={{ ...margins, paddingTop: UNDER_HEADER, paddingBottom: 24 }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { paddingBottom: 8 },
  above: { gap: 6, paddingHorizontal: 4, paddingBottom: 8 },
  nobody: { paddingHorizontal: 4, paddingVertical: 16 },
});

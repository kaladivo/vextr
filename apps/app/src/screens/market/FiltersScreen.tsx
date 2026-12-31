import { useState } from "react";
import { View } from "react-native";
import { useI18n } from "@/i18n";
import { activeFilters, type Filters, model, noFilters, useFilters, useMatches } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { IconButton } from "@/ui/IconButton";
import { Screen } from "@/ui/Screen";
import { SheetScreen, useCloseSheet } from "@/ui/sheet";
import { usePane, useRoom } from "@/ui/theme";
import { FilterFields } from "./FilterFields";

/** The kinds and the search stay, because they are on the market itself. */
const cleared = ({ chips, search, price }: Filters): Filters => ({ ...noFilters(price.currency), chips, search });

/** The new key also empties the fields that hold what was typed. */
const useClear = (filters: Filters, onChange: (filters: Filters) => void) => {
  const [key, setKey] = useState(0);
  const clear = () => {
    onChange(cleared(filters));
    setKey(key + 1);
  };
  return { key, clear };
};

const hasAny = (filters: Filters) =>
  filters.sort !== "newest" || activeFilters(filters).some(({ type }) => type !== "chip" && type !== "search");

/** A sheet with a button on a phone. Next to the list there is nothing to confirm, every choice shows there at once. */
export function FiltersScreen() {
  return useRoom().isWide ? <FiltersPage /> : <FiltersSheet />;
}

const TWO_COLUMNS = 560;

function FiltersPage() {
  const { t } = useI18n();
  const filters = useFilters();
  const goBack = useGoBack("/market");
  const { width } = usePane();
  const { key, clear } = useClear(filters, model.market.setFilters);
  return (
    <Screen
      wide
      header={
        <BackHeader
          title={t("market.filters.title")}
          action={
            <>
              {hasAny(filters) && <Button kind="text" small label={t("market.filters.clearAll")} onPress={clear} />}
              <IconButton icon="close" label={t("common.actions.close")} onPress={goBack} />
            </>
          }
        />
      }
    >
      <View>
        <FilterFields
          key={key}
          filters={filters}
          onChange={model.market.setFilters}
          twoColumns={width >= TWO_COLUMNS}
          onLeave={(then) => then()}
        />
        <Button kind="quiet" label={t("common.actions.done")} onPress={goBack} style={{ marginTop: 28 }} />
      </View>
    </Screen>
  );
}

function FiltersSheet() {
  const { t } = useI18n();
  const applied = useFilters();
  const [filters, setFilters] = useState(applied);
  const { key, clear } = useClear(filters, setFilters);
  return (
    <SheetScreen
      fallback="/market"
      title={t("market.filters.title")}
      tool={
        hasAny(filters) && <Button kind="text" small label={t("market.filters.clearAll")} onPress={clear} />
      }
      footer={<ApplyButton filters={filters} />}
    >
      <SheetFields key={key} filters={filters} onChange={setFilters} />
    </SheetScreen>
  );
}

function SheetFields(props: { readonly filters: Filters; readonly onChange: (filters: Filters) => void }) {
  const close = useCloseSheet();
  return <FilterFields {...props} onLeave={close} />;
}

function ApplyButton({ filters }: { readonly filters: Filters }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  const count = useMatches(filters);
  return (
    <Button
      label={count > 0 ? t("market.filters.applyCount", { count }) : t("market.filters.applyZero")}
      disabled={count === 0}
      onPress={() => {
        model.market.setFilters(filters);
        close();
      }}
    />
  );
}

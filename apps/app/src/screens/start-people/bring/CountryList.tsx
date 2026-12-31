import { useDeferredValue, useMemo, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useI18n } from "@/i18n";
import { countryNames } from "@/i18n/countryNames";
import type { Countries, Country } from "@/model";
import { SearchField } from "@/ui/Field";
import { Joined } from "@/ui/Joined";
import { Note } from "@/ui/Notes";
import { RadioRow } from "@/ui/Row";
import { useCloseSheet } from "@/ui/sheet";
import { usesMouse } from "@/ui/usesMouse";
import { findCountries, listCountries } from "./countrySearch";

/** Enough for one screen, so that the sheet opens at once. */
const FIRST = 15;

export function CountryList({
  countries,
  chosen,
  onChoose,
}: {
  readonly countries: Countries;
  readonly chosen: Country | null;
  readonly onChoose: (country: Country) => void;
}) {
  const { t, language } = useI18n();
  const close = useCloseSheet();
  const { height } = useWindowDimensions();
  const [search, setSearch] = useState("");
  const all = useMemo(() => listCountries(countries, countryNames(language)), [countries, language]);
  const found = useMemo(() => findCountries(all, search, countries.of), [all, countries, search]);
  const shown = useDeferredValue(found, found.slice(0, FIRST));
  const choose = (country: Country) => {
    onChoose(country);
    close();
  };
  return (
    // The sheet stays as high as the window, or the field would move while fewer countries match.
    <View style={[styles.list, { minHeight: height }]}>
      <SearchField
        label={t("bringPeople.phone.countrySearch")}
        value={search}
        onChange={setSearch}
        clearLabel={t("common.a11y.clearSearch")}
        autoFocus={usesMouse}
        onSubmitEditing={() => found[0] && choose(found[0].id)}
      />
      {found.length === 0 && <Note>{t("bringPeople.phone.noCountry")}</Note>}
      <Joined>
        {shown.map(({ id, name, callingCode }) => (
          <RadioRow
            key={id}
            title={`${name} (${callingCode})`}
            chosen={id === chosen}
            onChoose={() => choose(id)}
          />
        ))}
      </Joined>
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: 10 } });

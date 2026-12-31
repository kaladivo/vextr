import { useRouter } from "expo-router";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { StyleSheet, type TextInputInstance, View } from "react-native";
import { useI18n } from "@/i18n";
import { languageWords, paymentWords } from "@/i18n/words";
import {
  DISTANCES,
  type Filters,
  type Language,
  type Payment,
  readAmount,
  SORTS,
  type Sort,
  useClubs,
  useHiddenCircles,
} from "@/model";
import { AmountField } from "@/screens/shared/AmountField";
import { useFitsTwo } from "@/screens/shared/useFitsTwo";
import { ChoiceRows } from "@/screens/shared/ChoiceRows";
import { PlaceField } from "@/screens/shared/PlaceField";
import { Chip, ChipWrap } from "@/ui/Chip";
import { Joined } from "@/ui/Joined";
import { SectionHeading } from "@/ui/Notes";
import { SettingsRow } from "@/ui/Row";
import { connectionKeys, howKeys, sortKeys } from "./filterWords";

const USUAL_DISTANCE = 25;
const payments: readonly Payment[] = ["cash", "bank", "lightning", "onchain"];
const languages: readonly Language[] = ["cs", "sk", "en", "other"];
const connections = ["all", "friends", "friends of friends", "clubs"] as const;
const ways = ["in person", "remote"] as const;

type Props = {
  readonly filters: Filters;
  readonly onChange: (filters: Filters) => void;
  readonly twoColumns?: boolean;
  /** Before another page opens. */
  readonly onLeave: (then: () => void) => void;
};

/** Everything that can be filtered, for the sheet on a phone and for the page next to the list. */
export function FilterFields({ filters, onChange, twoColumns = false, onLeave }: Props) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const router = useRouter();
  const clubs = useClubs();
  const hiddenCircles = useHiddenCircles();
  const fitsTwo = useFitsTwo();
  const max = useRef<TextInputInstance>(null);
  const { savedOnly, connection, near, price, how, sort, club } = filters;
  const set = (changes: Partial<Filters>) => onChange({ ...filters, ...changes });
  const setPrice = (changes: Partial<Filters["price"]>) => set({ price: { ...price, ...changes } });
  const canSortByPremium = filters.chips.length === 0 || filters.chips.some((chip) => chip.endsWith("bitcoin"));
  const sorts = SORTS.filter((name) => name !== "lowest premium" || canSortByPremium);
  const distances = DISTANCES.map((km) => ({ value: km, label: t("market.filters.place.distance", { km }) }));

  const first = (
    <>
      <View style={styles.saved}>
        <ChipWrap label={t("market.sections.saved")}>
          <Chip
            choice="one"
            label={t("market.sections.all")}
            chosen={!savedOnly}
            onPress={() => set({ savedOnly: false })}
          />
          <Chip
            choice="one"
            label={t("market.sections.saved")}
            chosen={savedOnly}
            onPress={() => set({ savedOnly: true })}
          />
        </ChipWrap>
      </View>
      <Group title={t("market.filters.connection.label")}>
        {connections.map((name) => (
          <Chip
            key={name}
            choice="one"
            label={t(connectionKeys[name])}
            chosen={connection === name}
            onPress={() => set({ connection: name })}
          />
        ))}
      </Group>
      <SectionHeading>{t("market.filters.place.label")}</SectionHeading>
      <Joined>
        <PlaceField
          label={t("market.filters.place.placeholder")}
          {...(near && { chosen: near.place.name })}
          onChoose={(place) => set({ near: { place, distance: near?.distance ?? USUAL_DISTANCE } })}
          onClear={() => set({ near: null })}
        />
        <ChoiceRows
          icon="pin"
          label={t("market.filters.place.distance", { km: near?.distance ?? USUAL_DISTANCE })}
          choices={distances}
          chosen={near?.distance ?? USUAL_DISTANCE}
          onChoose={(distance) => near && set({ near: { ...near, distance } })}
          disabled={near === null}
        />
      </Joined>
      <SectionHeading>{`${t("market.filters.price.label")}, ${format.currency(price.currency)}`}</SectionHeading>
      <Joined sideBySide={fitsTwo}>
        <PriceLimit
          label={t("market.filters.price.min")}
          value={price.min}
          next={max}
          onChange={(limit) => setPrice({ min: limit, freeOnly: false })}
        />
        <PriceLimit
          label={t("market.filters.price.max")}
          ref={max}
          value={price.max}
          onChange={(limit) => setPrice({ max: limit, freeOnly: false })}
        />
      </Joined>
      <View style={styles.free}>
        <ChipWrap>
          <Chip
            label={t("market.filters.price.freeOnly")}
            chosen={price.freeOnly}
            onPress={() => setPrice({ min: null, max: null, freeOnly: !price.freeOnly })}
          />
        </ChipWrap>
      </View>
    </>
  );
  const second = (
    <>
      <Several
        title={t("market.filters.payment.label")}
        items={payments}
        chosen={filters.payments}
        labelOf={(payment) => paymentWords(i18n, [payment])}
        onChange={(next) => set({ payments: next })}
      />
      <Several
        title={t("market.filters.delivery.label")}
        items={ways}
        chosen={how}
        labelOf={(way) => t(howKeys[way])}
        onChange={(next) => set({ how: next })}
      />
      <Several
        title={t("market.filters.language.label")}
        items={languages}
        chosen={filters.languages}
        labelOf={(language) => languageWords(i18n, [language])}
        onChange={(next) => set({ languages: next })}
      />
      <View style={styles.rows}>
        <Joined>
          {clubs.length > 0 && (
            <ChoiceRows
              icon="people"
              label={t("market.filters.club.label")}
              value={clubs.find(({ id }) => id === club)?.name ?? t("market.filters.club.all")}
              choices={[
                { value: null, label: t("market.filters.club.all") },
                ...clubs.map(({ id, name }) => ({ value: id, label: name })),
              ]}
              chosen={club}
              onChoose={(id: string | null) => set({ club: id })}
            />
          )}
          <ChoiceRows<Sort>
            icon="filter"
            label={t("market.filters.sort.label")}
            value={t(sortKeys[sort])}
            choices={sorts.map((name) => ({ value: name, label: t(sortKeys[name]) }))}
            chosen={sort}
            onChoose={(name) => set({ sort: name })}
          />
          {hiddenCircles.length > 0 && (
            <SettingsRow
              icon="hidden"
              label={t("market.hiddenCircles.title")}
              value={format.number(hiddenCircles.length)}
              onPress={() => onLeave(() => router.push("/hidden-circles"))}
            />
          )}
        </Joined>
      </View>
    </>
  );
  if (!twoColumns)
    return (
      <>
        {first}
        {second}
      </>
    );
  return (
    <View style={styles.columns}>
      <View style={styles.column}>{first}</View>
      <View style={styles.column}>{second}</View>
    </View>
  );
}

function Group({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <>
      <SectionHeading>{title}</SectionHeading>
      <ChipWrap label={title}>{children}</ChipWrap>
    </>
  );
}

function Several<Item extends string>({
  title,
  items,
  chosen,
  labelOf,
  onChange,
}: {
  readonly title: string;
  readonly items: readonly Item[];
  readonly chosen: readonly Item[];
  readonly labelOf: (item: Item) => string;
  readonly onChange: (chosen: readonly Item[]) => void;
}) {
  return (
    <Group title={title}>
      {items.map((item) => {
        const isChosen = chosen.includes(item);
        return (
          <Chip
            key={item}
            label={labelOf(item)}
            chosen={isChosen}
            onPress={() => onChange(isChosen ? chosen.filter((other) => other !== item) : [...chosen, item])}
          />
        );
      })}
    </Group>
  );
}

const read = (typed: string) => {
  const amount = readAmount(typed);
  return amount === null ? null : Number(amount);
};

function PriceLimit({
  label,
  value,
  onChange,
  ...fields
}: {
  readonly label: string;
  readonly value: number | null;
  readonly onChange: (value: number | null) => void;
  readonly ref?: RefObject<TextInputInstance | null>;
  readonly next?: RefObject<TextInputInstance | null>;
}) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  // "Clear all" and "Free only" empty the field from outside.
  const shown = read(typed) === value ? typed : value === null ? "" : String(value);
  return (
    <AmountField
      {...fields}
      label={label}
      value={shown}
      placeholder={t("market.filters.price.any")}
      onChange={(next) => {
        setTyped(next);
        onChange(read(next));
      }}
    />
  );
}

const styles = StyleSheet.create({
  saved: { paddingTop: 4 },
  free: { paddingTop: 8 },
  rows: { paddingTop: 18 },
  columns: { flexDirection: "row", gap: 28 },
  column: { flex: 1, minWidth: 0 },
});

import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { type I18n, useI18n } from "@/i18n";
import {
  type ActiveFilter,
  type MarketEmpty as Reason,
  model,
  noFilters,
  useClubs,
  useFilters,
  useSetup,
} from "@/model";
import { Crowd } from "@/ui/art/Crowd";
import { Stall } from "@/ui/art/Scene";
import { Button } from "@/ui/Button";
import { ChipWrap, RemovableChip } from "@/ui/Chip";
import { SectionHeading } from "@/ui/Notes";
import { OfferCardPlaceholder } from "@/ui/OfferCard";
import { UNDER_HEADER } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { space, usePane, useRoom } from "@/ui/theme";
import { TARGET } from "@/ui/Touch";
import { activeFilterWords } from "./filterWords";
import { useHiddenCount } from "./hiddenNotice";
import { repeatsEmpty, SetupCard } from "./SetupCard";

/** Only a search is on, so the filters are not to blame. */
const onlySearches = (active: readonly ActiveFilter[]) => active.every(({ type }) => type === "search");

const copies = {
  "no people": "noPeople",
  "waiting for friends": "waiting",
  "no offers": "noOffers",
  "all filtered": "allFiltered",
  offline: "offline",
  loading: "loadingFirst",
} as const satisfies Record<Reason, string>;

/** Without people there is no list to stand next to, so a wide window is one page. Below an open invite it stays a list. */
export const useHasOwnPage = (reason: Reason | null) => {
  const { isWide, hidesArt } = useRoom();
  const { isAlone } = usePane();
  return reason === "no people" && isWide && isAlone && !hidesArt;
};

/** Instead of the list: why it is empty and the one thing to do about it. */
export function MarketEmpty({
  reason,
  active,
  refreshing,
}: {
  readonly reason: Reason;
  readonly active: readonly ActiveFilter[];
  readonly refreshing: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const filters = useFilters();
  const setup = useSetup();
  const foundNothing = reason === "all filtered" && onlySearches(active);
  const copy = foundNothing ? "nothingFound" : copies[reason];
  const act = {
    "no people": () => router.push("/bring/qr"),
    "waiting for friends": () => router.push("/bring/qr"),
    "no offers": () => router.push("/new-offer"),
    "all filtered": () =>
      model.market.setFilters(foundNothing ? { ...filters, search: "" } : noFilters(filters.price.currency)),
    offline: model.app.retryConnection,
    loading: () => void model.market.refresh(),
  }[reason];
  const isLoading = reason === "loading";
  const { hasRail, isWide } = useRoom();
  const card = setup && !repeatsEmpty(setup, reason) && (
    <View style={styles.setup}>
      <SetupCard setup={setup} />
    </View>
  );
  const isPageOfItsOwn = useHasOwnPage(reason);
  if (isPageOfItsOwn)
    return (
      <View style={styles.page}>
        <View style={styles.pageWords}>
          <Text variant="display" level={2}>
            {t(`market.empty.${copy}.title`)}
          </Text>
          <Text variant="large" colour="ink2">
            {t(`market.empty.${copy}.body`)}
          </Text>
          <Button label={t(`market.empty.${copy}.action`)} onPress={act} style={styles.pageButton} />
          <MoreWays />
          {card}
        </View>
        <LargeStall />
      </View>
    );
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {reason === "all filtered" && (
        <View style={styles.count}>
          <Text variant="meta" colour="ink2">
            {t("market.resultCount", { count: 0 })}
          </Text>
        </View>
      )}
      {reason === "no people" && <Stall scene="empty" />}
      {!hasRail && (reason === "no offers" || reason === "waiting for friends" || reason === "all filtered") && <Crowd picture="two" height={190} />}
      {!hasRail && reason === "offline" && <Crowd picture="alone" height={190} />}
      <View style={styles.words}>
        <Text variant={isLoading ? "heading" : "empty"}>{t(`market.empty.${copy}.title`)}</Text>
        <Text variant="large" colour="ink2">
          {t(`market.empty.${copy}.body`)}
        </Text>
      </View>
      {reason === "all filtered" && !foundNothing && <FiltersOn active={active} />}
      {isLoading ? (
        <>
          <OfferCardPlaceholder />
          <OfferCardPlaceholder />
          <OfferCardPlaceholder />
          <Button kind="quiet" small busy={refreshing} label={t(`market.empty.${copy}.action`)} onPress={act} />
        </>
      ) : (
        <Button label={t(`market.empty.${copy}.action`)} onPress={act} style={styles.button} />
      )}
      {reason === "no people" && <MoreWays />}
      {reason === "no offers" && <HiddenLink />}
      {!isWide && reason !== "all filtered" && !isLoading && card}
    </ScrollView>
  );
}

/** Clubs, phone contacts and Nostr, for those who have no friend at hand. */
function MoreWays() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <Button kind="text" label={t("people.moreWays")} onPress={() => router.push("/bring")} style={styles.button} />
  );
}

function LargeStall() {
  const { width } = usePane();
  const { height } = useWindowDimensions();
  return (
    <View style={styles.art}>
      <Stall scene="empty" isTwice={width >= 900 && height >= 720} />
    </View>
  );
}

function FiltersOn({ active }: { readonly active: readonly ActiveFilter[] }) {
  const i18n: I18n = useI18n();
  const { t } = useI18n();
  const clubs = useClubs();
  const clubName = (id: string) => clubs.find((club) => club.id === id)?.name ?? "";
  return (
    <View style={styles.filters}>
      <SectionHeading>{i18n.t("market.empty.allFiltered.activeHeading")}</SectionHeading>
      <ChipWrap label={i18n.t("market.empty.allFiltered.activeHeading")}>
        {active.map((filter) => {
          const label = activeFilterWords(i18n, filter, clubName);
          return (
            <RemovableChip
              key={`${filter.type} ${label}`}
              label={label}
              spokenLabel={t("market.empty.allFiltered.removeA11y", { filter: label })}
              onRemove={() => model.market.setFilters(filter.without)}
            />
          );
        })}
      </ChipWrap>
    </View>
  );
}

/** What is hidden can be the reason why there is nothing here. */
function HiddenLink() {
  const router = useRouter();
  const { t } = useI18n();
  const count = useHiddenCount();
  if (count === 0) return null;
  return <Button kind="text" label={t("market.hidden.title")} onPress={() => router.push("/hidden")} />;
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    width: "100%",
    maxWidth: 1072,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 40,
    padding: 24,
  },
  pageWords: { flex: 1, maxWidth: 340, gap: 12, marginLeft: 16 },
  pageButton: { marginTop: 16 },
  art: { flex: 2, minWidth: 0, maxWidth: 616 },
  content: { paddingHorizontal: space.margin, paddingTop: UNDER_HEADER + 4, paddingBottom: 30, gap: 10 },
  count: { minHeight: TARGET, justifyContent: "center", paddingLeft: 4, marginTop: -4, marginBottom: -6 },
  words: { gap: 6, paddingHorizontal: 6, paddingTop: 14, paddingBottom: 8 },
  filters: { marginTop: -14, marginBottom: 8 },
  setup: { marginTop: 14 },
  button: { width: "100%", maxWidth: 440 },
});

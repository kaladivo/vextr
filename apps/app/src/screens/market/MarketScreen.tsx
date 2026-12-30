import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { type Href, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import {
  CHIPS,
  type Chip as ChipName,
  type MarketRow,
  model,
  type OfferCard,
  useFilters,
  useMarket,
  useSetup,
} from "@/model";
import { Cell, listMargin, useColumns } from "@/screens/shared/useColumns";
import { useDetail } from "@/shell/navigation";
import { OfflineNotice } from "@/shell/OfflineNotice";
import { Chip, ChipStrip, ChipWrap, IconChip } from "@/ui/Chip";
import { IconButton } from "@/ui/IconButton";
import { FloatingPill } from "@/ui/Messages";
import { NEW_OFFER_ROOM, NewOfferButton, useIsScrolled } from "@/ui/NewOfferButton";
import { TodoDot } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { space, usePane, useRoom } from "@/ui/theme";
import { Touch } from "@/ui/Touch";
import { chipKeys } from "./filterWords";
import { HiddenSnack, useHidden } from "./hiddenNotice";
import { MarketEmpty, useHasOwnPage } from "./MarketEmpty";
import { MarketHeader } from "./MarketHeader";
import { CrowdRow, MarketGap, OfferRow } from "./MarketRows";
import { SetupCard } from "./SetupCard";
import { KindsWithArrow } from "./KindsWithArrow";
import { useSearch } from "./useSearch";

const chips = Object.keys(CHIPS) as readonly ChipName[];
const keyOf = ({ type, id }: MarketRow) => `${type} ${id}`;
const typeOf = ({ type }: MarketRow) => type;

/** The line with the number of offers says it until here. */
const PILL_FROM = 160;

export function MarketScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { hasRail } = useRoom();
  const columns = useColumns();
  const market = useMarket();
  const filters = useFilters();
  const { rows, empty, newOffers, refreshing, active } = market;
  const { openId, open, hrefOf } = useDetail("offer");
  const { open: openMine, hrefOf: hrefOfMine } = useDetail("my-offer");
  const [search, setSearch] = useSearch(filters);
  const { isScrolled, onScroll } = useIsScrolled();
  const [isPastTop, setIsPastTop] = useState(false);
  const list = useRef<FlashListRef<MarketRow>>(null);
  const isHiding = useHidden() !== null;

  const showNew = () => {
    model.market.showNew();
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };
  const refresh = () => {
    if (newOffers > 0) showNew();
    void model.market.refresh();
  };
  const openOffer = ({ id, mine }: OfferCard) => (mine ? openMine(id) : open(id));
  const openCrowd = (id: string) => router.push({ pathname: "/crowd/[id]", params: { id } });

  const hasPeople = empty !== "no people";
  const isFresh = empty === "no offers" || empty === "loading" || empty === "offline";
  const isPageOfItsOwn = useHasOwnPage(empty);
  const newOfferLabel = t("market.newOffer");
  return (
    <Screen
      scrolls={false}
      wide
      header={
        <>
          {!isPageOfItsOwn && (
            <MarketHeader list="market" search={search} onSearch={setSearch} tool={hasPeople && <FiltersButton />} />
          )}
          {empty !== "offline" && <OfflineNotice />}
          {hasPeople && !isFresh && <Kinds />}
        </>
      }
    >
      {empty ? (
        <>
          {empty === "all filtered" && (
            <View style={styles.countAlone}>
              <Text variant="meta" colour="ink2">
                {t("market.resultCount", { count: 0 })}
              </Text>
            </View>
          )}
          <MarketEmpty reason={empty} active={active} refreshing={refreshing} />
        </>
      ) : (
        <FlashList
          ref={list}
          data={rows}
          numColumns={columns}
          extraData={openId}
          keyExtractor={keyOf}
          getItemType={typeOf}
          renderItem={({ item }) => (
            <Cell columns={columns}>
              {item.type === "offer" ? (
                <OfferRow
                  offer={item.offer}
                  href={(item.offer.mine ? hrefOfMine : hrefOf)(item.id)}
                  selected={item.id === openId}
                  onOpen={openOffer}
                />
              ) : (
                <CrowdRow crowd={item} onOpen={openCrowd} />
              )}
            </Cell>
          )}
          ItemSeparatorComponent={MarketGap}
          ListHeaderComponent={
            <Cell columns={columns}>
              <ListTop onRefresh={refresh} onShowNew={showNew} />
            </Cell>
          }
          onScroll={(event) => {
            onScroll(event);
            setIsPastTop(event.nativeEvent.contentOffset.y > PILL_FROM);
          }}
          onRefresh={refresh}
          refreshing={refreshing}
          drawDistance={600}
          showsVerticalScrollIndicator={hasRail}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: listMargin(columns),
            paddingBottom: hasRail ? 24 : NEW_OFFER_ROOM,
          }}
        />
      )}
      {newOffers > 0 && isPastTop && !hasRail && !empty && (
        <FloatingPill label={t("market.newOffersPill", { count: newOffers })} onPress={showNew} />
      )}
      {!isHiding && (!empty || empty === "loading") && (
        <NewOfferButton label={newOfferLabel} small={isScrolled} onPress={() => router.push("/new-offer")} />
      )}
      <HiddenSnack />
    </Screen>
  );
}

const useFiltersOn = () => useMarket().active.filter(({ type }) => type !== "chip" && type !== "search").length;

const filtersPage: Href = "/filters";

function FiltersButton() {
  const { t } = useI18n();
  const router = useRouter();
  const count = useFiltersOn();
  return (
    <IconChip
      icon="filter"
      label={count > 0 ? t("market.filtersActiveA11y", { count }) : t("common.a11y.filters")}
      chosen={count > 0}
      onPress={() => router.navigate(filtersPage)}
    />
  );
}

const SHOWS_ALL_KINDS = 432;

/** The six kinds of offers. A phone has them in one line with the filters in front. */
function Kinds() {
  const { t } = useI18n();
  const { hasRail, isShort } = useRoom();
  const { width } = usePane();
  const filters = useFilters();
  const kinds = chips.map((name) => {
    const chosen = filters.chips.includes(name);
    const others = filters.chips.filter((other) => other !== name);
    return (
      <Chip
        key={name}
        label={t(chipKeys[name])}
        chosen={chosen}
        onPress={() => model.market.setFilters({ ...filters, chips: chosen ? others : [...filters.chips, name] })}
      />
    );
  });
  if (hasRail)
    return width >= SHOWS_ALL_KINDS && !isShort ? (
      <View style={styles.kinds}>
        <ChipWrap>{kinds}</ChipWrap>
      </View>
    ) : (
      <KindsWithArrow>{kinds}</KindsWithArrow>
    );
  return (
    <ChipStrip>
      <FiltersButton />
      {kinds}
    </ChipStrip>
  );
}

/** Scrolls away with the list: what to set up, and how many offers there are. */
function ListTop({ onRefresh, onShowNew }: { readonly onRefresh: () => void; readonly onShowNew: () => void }) {
  const { t } = useI18n();
  const { isWide } = useRoom();
  const { count, newOffers, refreshing, active } = useMarket();
  const setup = useSetup();
  return (
    <>
      {setup && !isWide && active.length === 0 && <SetupCard setup={setup} />}
      <View style={styles.count}>
        <Text variant="meta" colour="ink2" accessibilityLiveRegion="polite">
          {t("market.resultCount", { count })}
        </Text>
        <View style={styles.renew}>
          {newOffers > 0 && (
            <Touch onPress={onShowNew} style={styles.new}>
              <TodoDot />
              <Text strong>{t("market.newOffersPill", { count: newOffers })}</Text>
            </Touch>
          )}
          {Platform.OS === "web" && (
            <IconButton
              icon="retry"
              size={20}
              colour="ink2"
              label={t("market.refreshA11y")}
              disabled={refreshing}
              onPress={onRefresh}
            />
          )}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  renew: { flexDirection: "row", alignItems: "center", marginLeft: "auto" },
  kinds: { paddingHorizontal: space.margin, paddingBottom: 4, paddingTop: 4 },
  count: { minHeight: 36, flexDirection: "row", flexWrap: "wrap", alignItems: "center", paddingLeft: 4 },
  countAlone: { minHeight: 36, justifyContent: "center", paddingLeft: 20 },
  new: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 },
});

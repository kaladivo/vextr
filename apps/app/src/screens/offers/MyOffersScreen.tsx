import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { memo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type MyOfferCard, type MyOffers, namesOf, useMyOffers } from "@/model";
import { matches } from "@/model/search";
import { MarketHeader } from "@/screens/market/MarketHeader";
import { MarketGap } from "@/screens/market/MarketRows";
import { ModelOfferCard } from "@/screens/shared/ModelOfferCard";
import { Cell, listMargin, useColumns } from "@/screens/shared/useColumns";
import { STARTS_AGAIN, useListTop } from "@/screens/shared/useListTop";
import { useDetail } from "@/shell/navigation";
import { OfflineNotice } from "@/shell/OfflineNotice";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { Joined } from "@/ui/Joined";
import { listKeyboard } from "@/ui/keyboard";
import { NEW_OFFER_ROOM, NewOfferButton, useNewOfferSize } from "@/ui/NewOfferButton";
import { SectionHeading } from "@/ui/Notes";
import { Screen, UNDER_HEADER } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { space, useRoom } from "@/ui/theme";
import { StatusRow, useOfferStatus } from "./SendingRow";
import { audienceWords, clubNames } from "./words";

const sections = ["active", "paused", "ended"] as const;
type Section = (typeof sections)[number];

type Row =
  { readonly type: "heading"; readonly section: Section } | { readonly type: "offer"; readonly offer: MyOfferCard };

const textsOf = ({ title, text, areas }: MyOfferCard) => [title, text, ...areas.flatMap(({ name }) => namesOf(name))];

const rowsOf = (offers: MyOffers, search: string): readonly Row[] =>
  sections.flatMap((section) => {
    const found = offers[section].filter((offer) => matches(search, textsOf(offer)));
    if (found.length === 0) return [];
    return [{ type: "heading", section } as const, ...found.map((offer) => ({ type: "offer", offer }) as const)];
  });

const keyOf = (row: Row) => (row.type === "heading" ? row.section : row.offer.id);
const typeOf = ({ type }: Row) => type;

const hasNone = (offers: MyOffers) => sections.every((section) => offers[section].length === 0);

export function MyOffersScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { hasRail } = useRoom();
  const columns = useColumns();
  const offers = useMyOffers();
  const [search, setSearch] = useState("");
  const { openId, open, hrefOf } = useDetail("my-offer");
  const { isSmall, ...scroll } = useNewOfferSize();
  const rows = rowsOf(offers, search);
  const list = useListTop<Row>(`${offers.active[0]?.id} ${search}`);
  const isEmpty = hasNone(offers);
  const newOffer = () => router.push("/new-offer");
  return (
    <Screen
      scrolls={false}
      wide
      header={
        <>
          <MarketHeader list="my-offers" search={search} onSearch={setSearch} />
          <OfflineNotice />
        </>
      }
    >
      {isEmpty ? (
        <NoOffers onNewOffer={newOffer} />
      ) : rows.length === 0 ? (
        <View role="status" style={styles.nothing}>
          <Text variant="large" colour="ink2">
            {t("market.empty.nothingFound.title")}
          </Text>
          <Button kind="quiet" small label={t("market.empty.nothingFound.action")} onPress={() => setSearch("")} />
        </View>
      ) : (
        <FlashList
          ref={list}
          maintainVisibleContentPosition={STARTS_AGAIN}
          data={rows}
          numColumns={columns}
          extraData={openId}
          keyExtractor={keyOf}
          getItemType={typeOf}
          overrideItemLayout={(layout, row) => {
            layout.span = row.type === "heading" ? columns : 1;
          }}
          renderItem={({ item }) => (
            <Cell columns={columns}>
              {item.type === "heading" ? (
                <SectionHeading>{t(`market.sections.${item.section}`)}</SectionHeading>
              ) : (
                <MyOfferRow
                  offer={item.offer}
                  href={hrefOf(item.offer.id)}
                  selected={item.offer.id === openId}
                  onOpen={open}
                />
              )}
            </Cell>
          )}
          ItemSeparatorComponent={MarketGap}
          {...scroll}
          drawDistance={600}
          showsVerticalScrollIndicator={hasRail}
          {...listKeyboard}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: listMargin(columns),
            paddingTop: UNDER_HEADER,
            paddingBottom: hasRail ? 24 : NEW_OFFER_ROOM,
          }}
        />
      )}
      {!isEmpty && <NewOfferButton label={t("market.newOffer")} small={isSmall} onPress={newOffer} />}
    </Screen>
  );
}

const MyOfferRow = memo(function MyOfferRow({
  offer,
  href,
  selected,
  onOpen,
}: {
  readonly offer: MyOfferCard;
  readonly href: string;
  readonly selected: boolean;
  readonly onOpen: (id: string) => void;
}) {
  const i18n = useI18n();
  const status = useOfferStatus(offer);
  const { id, audience } = offer;
  const open = () => onOpen(id);
  const who = audienceWords(i18n, { to: audience.to, clubs: clubNames(audience) });
  return (
    <Joined>
      <ModelOfferCard offer={offer} who={who} href={href} selected={selected} onPress={open} />
      {status && <StatusRow status={status} selected={selected} onOpen={open} />}
    </Joined>
  );
});

function NoOffers({ onNewOffer }: { readonly onNewOffer: () => void }) {
  const { t } = useI18n();
  const { hasRail, hidesArt } = useRoom();
  return (
    <ScrollView contentContainerStyle={styles.empty}>
      {!hasRail && !hidesArt && <Crowd picture="two" height={190} />}
      <View style={styles.words}>
        <Text variant="empty">{t("market.empty.myOffers.title")}</Text>
        <Text variant="large" colour="ink2">
          {t("market.empty.myOffers.body")}
        </Text>
      </View>
      <Button label={t("market.empty.myOffers.action")} onPress={onNewOffer} style={styles.button} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  empty: { paddingHorizontal: space.margin, paddingTop: UNDER_HEADER + 4, paddingBottom: 30, gap: 10 },
  words: { gap: 6, paddingHorizontal: 6, paddingTop: 14, paddingBottom: 8 },
  button: { width: "100%", maxWidth: 440 },
  nothing: { padding: 20, paddingTop: UNDER_HEADER + 20, gap: 12, alignItems: "flex-start" },
});

import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Crowd, type OfferCard, useCrowd, useFriend } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Intro } from "@/ui/Notes";
import { Screen, UNDER_HEADER } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { space, useRoom } from "@/ui/theme";
import { HiddenSnack } from "./hiddenNotice";
import { MarketGap, OfferRow } from "./MarketRows";
import { HideCircleSheet } from "./offer/HideCircleSheet";

const keyOf = ({ id }: OfferCard) => id;

/** Offers that reached me only through one number that very many people saved. */
export function CrowdScreen({ id }: { readonly id: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useGoBack("/market");
  const { isWide } = useRoom();
  const crowd = useCrowd(id);
  const open = ({ id: offerId }: OfferCard) => router.push({ pathname: "/offer/[id]", params: { id: offerId } });
  const header = <BackHeader title={crowd?.person.name ?? ""} icon={isWide ? "close" : "back"} onBack={goBack} />;
  if (!crowd)
    return (
      <Screen header={header}>
        <Intro title={t("market.empty.allFiltered.title")} />
        <Button label={t("chats.empty.noChats.action")} onPress={goBack} />
      </Screen>
    );
  return (
    <Screen scrolls={false} header={header}>
      <FlashList
        data={crowd.offers}
        keyExtractor={keyOf}
        renderItem={({ item }) => (
          <OfferRow offer={item} href={`/offer/${encodeURIComponent(item.id)}`} onOpen={open} />
        )}
        ItemSeparatorComponent={MarketGap}
        ListHeaderComponent={<Top crowd={crowd} onHidden={goBack} />}
        drawDistance={600}
        contentContainerStyle={styles.list}
      />
      {!isWide && <HiddenSnack />}
    </Screen>
  );
}

/** What can be done about so many offers. */
function Top({
  crowd: { person, offers, isCapped, leftOut },
  onHidden,
}: {
  readonly crowd: Crowd;
  readonly onHidden: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const isFriend = useFriend(person.id).state === "ready";
  const circle = offers.flatMap(({ connections }) => connections).find((item) => item.via === "contact");
  return (
    <View style={styles.top}>
      <Tile style={styles.tile}>
        {!leftOut && <Text>{t("market.popularCircle.suggestion", { name: person.name })}</Text>}
        {isCapped && (
          <Text variant="meta" colour="ink2">
            {t("market.popularCircle.moreNotLoaded")}
          </Text>
        )}
        <View style={styles.buttons}>
          <Button
            kind="raised"
            small
            grow
            label={t("market.popularCircle.manageInPeople")}
            onPress={() =>
              isFriend
                ? router.push({ pathname: "/friend/[id]", params: { id: person.id } })
                : router.push({ pathname: "/connecting", params: { name: person.name } })
            }
          />
          <Button
            kind="raised"
            small
            grow
            label={t("offerDetail.actions.hideCircleConfirm.confirm")}
            onPress={() => setIsAsking(true)}
          />
        </View>
      </Tile>
      <Text variant="meta" colour="ink2" style={styles.count}>
        {t("market.resultCount", { count: offers.length })}
      </Text>
      {circle && (
        <HideCircleSheet
          circle={{ ids: [circle.circle], name: person.name }}
          open={isAsking}
          onClose={() => setIsAsking(false)}
          onHidden={onHidden}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.margin, paddingTop: UNDER_HEADER, paddingBottom: 24 },
  top: { paddingTop: 4 },
  tile: { padding: 14, gap: 10 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  count: { paddingLeft: 4, paddingTop: 16, paddingBottom: 8 },
});

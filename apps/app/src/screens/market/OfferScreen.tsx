import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { keepTogether, useI18n } from "@/i18n";
import { type OfferDetail, useOffer } from "@/model";
import { offerWords } from "@/screens/shared/ModelOfferCard";
import { useDetailBack } from "@/shell/navigation";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Icon } from "@/ui/Icon";
import { Intro } from "@/ui/Notes";
import { OfferCardPlaceholder, WhoRow } from "@/ui/OfferCard";
import { Screen, usePageTop } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { IconButton } from "@/ui/IconButton";
import { usePane, useRoom } from "@/ui/theme";
import { OfferConnections } from "./offer/OfferConnections";
import { BitcoinPriceBlock, OfferFactsBlock } from "./offer/OfferFactsBlock";
import { OfferFooter } from "./offer/OfferFooter";
import { OfferHero } from "./offer/OfferHero";
import { OfferTools } from "./offer/OfferTools";
import { RequestBox } from "./offer/RequestBox";
import { useHasAside } from "./offer/useHasAside";

/** Room for a wider aside and for the big price. */
const ROOMY = 760;
const MAX_COLUMN = 560;

export function OfferScreen({ id, write }: { readonly id: string; readonly write?: string }) {
  const { state, ...page } = useOffer(id);
  const back = useDetailBack("/market");
  if ("offer" in page) return <Offer key={id} offer={page.offer} startsWriting={write !== undefined} />;
  return (
    <Screen header={<BackHeader onBack={back} />}>{state === "loading" ? <OfferCardPlaceholder /> : <Gone />}</Screen>
  );
}

function Gone() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <View style={styles.gone}>
      <Crowd picture="two" height={190} />
      <Intro title={t("offerDetail.footer.endedNote")} />
      <Button label={t("chats.empty.noChats.action")} onPress={() => router.navigate("/market")} />
    </View>
  );
}

function Offer({ offer, startsWriting }: { readonly offer: OfferDetail; readonly startsWriting: boolean }) {
  const [isWriting, setIsWriting] = useState(startsWriting);
  const write = { isWriting, onWrite: () => setIsWriting(true) };
  return useHasAside() ? <InColumns offer={offer} {...write} /> : <InOneColumn offer={offer} />;
}

function InOneColumn({ offer }: { readonly offer: OfferDetail }) {
  const router = useRouter();
  const back = useDetailBack("/market");
  const { width, left, right } = usePane();
  const { isLow, isShort } = useRoom();
  const { id, connections } = offer;
  return (
    <Screen
      header={<BackHeader onBack={back} action={<OfferTools offer={offer} />} />}
      footer={
        <View>
          <OfferFooter offer={offer} onWrite={() => router.push({ pathname: "/offer/[id]/request", params: { id } })} />
        </View>
      }
    >
      <OfferHero
        offer={offer}
        width={Math.min(width, MAX_COLUMN) - left - right}
        height={isLow ? 112 : isShort ? 176 : 208}
        personHeight={isLow ? 112 : 138}
      />
      <OfferWords offer={offer} />
      <OfferPrice offer={offer} />
      {connections.length > 0 && <OfferConnections connections={connections} limit={3} />}
      <View style={styles.facts}>
        <OfferFactsBlock offer={offer} />
      </View>
    </Screen>
  );
}

function InColumns({
  offer,
  isWriting,
  onWrite,
}: {
  readonly offer: OfferDetail;
  readonly isWriting: boolean;
  readonly onWrite: () => void;
}) {
  const { t } = useI18n();
  const back = useDetailBack("/market");
  const { width, left, right } = usePane();
  const { height } = useWindowDimensions();
  const { isShort } = useRoom();
  const pageTop = usePageTop();
  const { id, footer, connections } = offer;
  return (
    <Screen wide>
      <OfferHero
        offer={offer}
        width={width - left - right}
        height={isShort ? 200 : Math.min(height * 0.345, width * 0.46)}
        personHeight={isShort ? 176 : 210}
        back={back && <IconButton icon="back" label={t("common.a11y.back")} background="page" onPress={back} />}
        tools={<OfferTools offer={offer} onPicture />}
      />
      <View style={styles.columns}>
        <View style={styles.main}>
          <OfferWords offer={offer} />
          <OfferPrice offer={offer} />
          <View style={styles.facts}>
            <OfferFactsBlock offer={offer} />
          </View>
        </View>
        <View role="complementary" style={[styles.aside, { top: pageTop, width: width >= ROOMY ? 300 : 252 }]}>
          {connections.length > 0 && (
            <OfferConnections connections={connections} limit={2} hasPictures={width >= ROOMY} />
          )}
          <View style={styles.action}>
            {isWriting && footer.state === "can request" ? (
              <RequestBox offerId={id} />
            ) : (
              <OfferFooter offer={offer} onWrite={onWrite} />
            )}
          </View>
        </View>
      </View>
    </Screen>
  );
}

/** Before the price, or it would look as if somebody could still ask. */
function NotActive({ status }: Pick<OfferDetail, "status">) {
  const { t } = useI18n();
  if (status === "active") return null;
  return (
    <View style={styles.state}>
      <Icon name="time" size={20} />
      <Text variant="large" strong style={styles.main}>
        {t(status === "ended" ? "offerDetail.footer.endedNote" : "offerDetail.footer.pausedNote")}
      </Text>
    </View>
  );
}

/** Who, how much and what, in the words of the author. */
function OfferWords({ offer }: { readonly offer: OfferDetail }) {
  const words = offerWords(useI18n(), offer);
  const { look, connection, more, side, type, sideLabel, price, title, text } = words;
  const ink = offer.status === "active" ? "ink" : "ink2";
  const hasAside = useHasAside();
  const isTight = usePane().width < ROOMY && hasAside;
  return (
    <View style={styles.words}>
      {offer.photos.length > 0 && (
        <View style={styles.who}>
          <WhoRow
            look={look}
            connection={connection}
            more={more}
            side={side}
            type={type}
            sideLabel={sideLabel}
            size={52}
          />
        </View>
      )}
      <NotActive status={offer.status} />
      <Text variant={isTight && price.length > 12 ? "empty" : "display"} colour={ink} selectable>
        {price}
      </Text>
      {title !== "" && (
        <Text variant="detailTitle" colour={ink} selectable style={styles.title}>
          {keepTogether(title)}
        </Text>
      )}
      {text !== "" && (
        <Text variant="large" colour={ink} selectable style={styles.text}>
          {keepTogether(text)}
        </Text>
      )}
    </View>
  );
}

function OfferPrice({ offer: { price, side, status } }: { readonly offer: OfferDetail }) {
  if (price.type !== "bitcoin" || status === "ended") return null;
  return (
    <View style={styles.price}>
      <BitcoinPriceBlock price={price} side={side} />
    </View>
  );
}

const sticky = Platform.select({ web: { position: "sticky" } as object });

const styles = StyleSheet.create({
  gone: { gap: 16, paddingTop: 4 },
  columns: { flexDirection: "row", alignItems: "flex-start", gap: 20, paddingTop: 2 },
  main: { flex: 1, minWidth: 0 },
  aside: { flexShrink: 0, ...sticky },
  action: { paddingTop: 16 },
  who: { paddingBottom: 12 },
  state: { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 8 },
  words: { paddingTop: 14, paddingHorizontal: 4 },
  title: { marginTop: 6 },
  text: { marginTop: 4 },
  price: { paddingTop: 14 },
  facts: { paddingTop: 16 },
});

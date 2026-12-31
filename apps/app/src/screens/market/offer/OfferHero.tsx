import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg from "react-native-svg";
import { useI18n } from "@/i18n";
import type { OfferDetail, Photo } from "@/model";
import { offerWords } from "@/screens/shared/ModelOfferCard";
import { SideTag } from "@/ui/SideTag";
import { Bust } from "@/ui/people/HiddenPerson";
import { Text } from "@/ui/Text";
import { radius, useColours, useRoom } from "@/ui/theme";
import { Touch } from "@/ui/Touch";
import { OfferPhoto, useIsShown } from "./OfferPhoto";
import { PhotoPager } from "./PhotoPager";

/** The top of an offer: its photos, or the hidden person when there are none. */
export function OfferHero({
  offer,
  width,
  height,
  personHeight,
  back,
  tools,
}: {
  readonly offer: OfferDetail;
  readonly width: number;
  readonly height: number;
  readonly personHeight: number;
  /** Both stand on the picture, when the page has no header. */
  readonly back?: ReactNode;
  readonly tools?: ReactNode;
}) {
  return (
    <View>
      {offer.photos.length > 0 ? (
        <OfferPhotos offerId={offer.id} photos={offer.photos} width={width} height={height} />
      ) : (
        <Person offer={offer} personHeight={personHeight} hasTools={tools !== undefined} />
      )}
      {back && <View style={styles.back}>{back}</View>}
      {tools && <View style={styles.tools}>{tools}</View>}
    </View>
  );
}

/** One photo after the other, and a tap opens them all. */
export function OfferPhotos({
  offerId,
  photos,
  width,
  height,
}: {
  readonly offerId: string;
  readonly photos: readonly Photo[];
  readonly width: number;
  readonly height: number;
}) {
  const colours = useColours();
  const [index, setIndex] = useState(0);
  return (
    <View style={styles.photos}>
      <PhotoPager photos={photos} index={index} onIndex={setIndex} width={width}>
        {(photo, place) => <Page offerId={offerId} photo={photo} index={place} total={photos.length} height={height} />}
      </PhotoPager>
      {photos.length > 1 && (
        <View style={[styles.counter, { backgroundColor: colours.page }]} pointerEvents="none">
          <Text variant="meta" strong cap={1.3}>{`${index + 1} / ${photos.length}`}</Text>
        </View>
      )}
    </View>
  );
}

function Page({
  offerId,
  photo,
  index,
  total,
  height,
}: {
  readonly offerId: string;
  readonly photo: Photo;
  readonly index: number;
  readonly total: number;
  readonly height: number;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const label = t("offerDetail.photoA11y", { index: index + 1, total });
  const isShown = useIsShown(photo);
  const isBehindCounter = !isShown && total > 1;
  const picture = (
    <OfferPhoto
      photo={photo}
      label={label}
      style={[styles.page, { minHeight: height }, isBehindCounter && styles.aboveCounter]}
    />
  );
  if (!isShown) return picture;
  return (
    <Touch
      aria-label={label}
      onPress={() => router.push({ pathname: "/offer/[id]/photos", params: { id: offerId, index } })}
      style={styles.page}
    >
      {picture}
    </Touch>
  );
}

const PERSON = 1.2;

function Person({
  offer,
  personHeight,
  hasTools,
}: {
  readonly offer: OfferDetail;
  readonly personHeight: number;
  /** The figure stands left of the buttons. */
  readonly hasTools: boolean;
}) {
  const i18n = useI18n();
  const colours = useColours();
  const { isNarrow } = useRoom();
  const { look, connection, more, side, type, sideLabel } = offerWords(i18n, offer);
  const size = personHeight * PERSON;
  return (
    <View style={[styles.person, { minHeight: personHeight, backgroundColor: colours.art }]}>
      <View style={styles.words}>
        <Text variant="detailTitle">{connection}</Text>
        {more !== undefined && (
          <Text variant="meta" colour="ink2">
            {more}
          </Text>
        )}
        <View style={styles.tag}>
          <SideTag side={side} type={type} label={sideLabel} />
        </View>
      </View>
      {!isNarrow && (
        <View style={[styles.figure, { width: size * 0.86 }, hasTools && styles.leftOfTools]} aria-hidden>
          <Svg
            width={size}
            height={size}
            viewBox="0 0 48 48"
            style={[styles.bust, { bottom: personHeight - size - 4 }]}
          >
            <Bust look={look} />
          </Svg>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tools: { position: "absolute", top: 12, right: 12, flexDirection: "row", gap: 8 },
  back: { position: "absolute", top: 12, left: 12 },
  photos: { borderRadius: radius.art, overflow: "hidden" },
  page: { width: "100%", flexGrow: 1 },
  aboveCounter: { paddingBottom: 48 },
  counter: {
    position: "absolute",
    right: 12,
    bottom: 12,
    borderRadius: 9,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  person: {
    borderRadius: radius.art,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
  },
  words: { flex: 1, minWidth: 0, gap: 4, paddingVertical: 16 },
  tag: { alignSelf: "flex-start", marginTop: 6 },
  figure: { alignSelf: "stretch", alignItems: "center" },
  leftOfTools: { marginRight: 88 },
  bust: { position: "absolute" },
});

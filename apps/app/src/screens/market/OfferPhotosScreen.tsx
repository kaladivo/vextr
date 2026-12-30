import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, type ScrollViewInstance, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "@/i18n";
import { type Photo, useOffer, usePhoto } from "@/model";
import { usePhotoSource } from "@/screens/shared/usePhotoSource";
import { useGoBack } from "@/shell/navigation";
import { IconButton } from "@/ui/IconButton";
import { Photo as Picture } from "@/ui/Photo";
import { RoutePortal } from "@/ui/sheet/Portal";
import { Text } from "@/ui/Text";
import { ThemeProvider, useColours } from "@/ui/theme";
import { Touch } from "@/ui/Touch";
import { usesMouse } from "@/ui/usesMouse";
import { OfferPhoto } from "./offer/OfferPhoto";
import { PhotoPager } from "./offer/PhotoPager";
import { ZoomablePhoto } from "./offer/ZoomablePhoto";

type Props = { readonly id: string; readonly index?: string };

/** The photos of an offer over everything else. It is dark in both themes, so that nothing competes with them. */
export function OfferPhotosScreen({ id, index }: Props) {
  const page = useOffer(id);
  const close = useGoBack({ pathname: "/offer/[id]", params: { id } });
  const photos = page.state === "ready" ? page.offer.photos : [];
  return (
    <RoutePortal onRequestClose={close}>
      <ThemeProvider mode="dark">
        <Viewer
          key={photos.length > 0 ? "photos" : "waiting"}
          photos={photos}
          start={Math.min(Math.max(0, Number(index) || 0), Math.max(0, photos.length - 1))}
          onClose={close}
        />
      </ThemeProvider>
    </RoutePortal>
  );
}

const TOP = 72;
const SIDE = usesMouse ? 84 : 12;

function Viewer({
  photos,
  start,
  onClose,
}: {
  readonly photos: readonly Photo[];
  readonly start: number;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  const colours = useColours();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(start);
  const [isZoomed, setIsZoomed] = useState(false);
  const pager = useRef<ScrollViewInstance>(null);
  const last = photos.length - 1;
  const hasThumbnails = photos.length > 1 && height >= 480;
  const top = TOP + insets.top;
  const bottom = insets.bottom + (hasThumbnails ? 96 : 24);

  const go = (next: number) => {
    if (next < 0 || next > last) return;
    setIndex(next);
    pager.current?.scrollTo({ x: next * width, animated: Math.abs(next - index) === 1 });
  };
  useKeys({ ArrowLeft: () => go(index - 1), ArrowRight: () => go(index + 1), Home: () => go(0), End: () => go(last) });

  const box = { width: width - SIDE * 2, height: height - top - bottom };
  return (
    <View style={[styles.viewer, { backgroundColor: colours.page }]}>
      <PhotoPager
        photos={photos}
        index={index}
        onIndex={setIndex}
        width={width}
        scrolls={!isZoomed}
        scrollRef={pager}
        style={StyleSheet.absoluteFill}
      >
        {(photo, place) => (
          <Pressable
            accessible={false}
            tabIndex={-1}
            onPress={usesMouse ? onClose : undefined}
            style={[styles.page, { height, paddingTop: top, paddingBottom: bottom }]}
          >
            <OnePhoto
              photo={photo}
              label={t("offerDetail.photoA11y", { index: place + 1, total: photos.length })}
              box={box}
              onZoom={setIsZoomed}
            />
          </Pressable>
        )}
      </PhotoPager>
      <View style={[styles.head, { top: insets.top + 12 }]} pointerEvents="box-none">
        <Text strong accessibilityLiveRegion="polite" style={styles.counter}>
          {photos.length > 1 ? `${index + 1} / ${photos.length}` : ""}
        </Text>
        <IconButton icon="close" background="tile" label={t("common.actions.close")} onPress={onClose} />
      </View>
      {usesMouse && photos.length > 1 && (
        <>
          <View style={[styles.arrow, styles.left, styles.mirrored]}>
            <IconButton
              icon="next"
              background="tile"
              label={t("common.a11y.previousPhoto")}
              disabled={index === 0}
              onPress={() => go(index - 1)}
            />
          </View>
          <View style={[styles.arrow, styles.right]}>
            <IconButton
              icon="next"
              background="tile"
              label={t("common.a11y.nextPhoto")}
              disabled={index === last}
              onPress={() => go(index + 1)}
            />
          </View>
        </>
      )}
      {hasThumbnails && (
        <View style={[styles.thumbnails, { bottom: insets.bottom + 20 }]} pointerEvents="box-none">
          {photos.map((photo, place) => (
            <Thumbnail
              key={photo.id}
              photo={photo}
              label={t("offerDetail.photoA11y", { index: place + 1, total: photos.length })}
              chosen={place === index}
              onPress={() => go(place)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

/** Keys of a real keyboard, which only the web has here. */
const useKeys = (actions: Readonly<Record<string, () => void>>) => {
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const listen = ({ key }: KeyboardEvent) => actions[key]?.();
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  });
};

type Box = { readonly width: number; readonly height: number };

/** The largest size with the shape of the photo. */
const fit = ({ width, height }: Photo, box: Box): Box => {
  if (width <= 0 || height <= 0) return box;
  const scale = Math.min(box.width / width, box.height / height);
  return { width: width * scale, height: height * scale };
};

function OnePhoto({
  photo,
  label,
  box,
  onZoom,
}: {
  readonly photo: Photo;
  readonly label: string;
  readonly box: Box;
  readonly onZoom: (isZoomed: boolean) => void;
}) {
  const loaded = usePhoto(photo);
  if (loaded.state === "asks first" || loaded.state === "failed")
    return <OfferPhoto photo={photo} label={label} style={[styles.problem, { width: Math.min(box.width, 480) }]} />;
  return (
    // A press on the photo itself does not close it.
    <Pressable accessible={false} tabIndex={-1} onPress={() => {}}>
      <ZoomablePhoto
        uri={loaded.state === "ready" ? loaded.uri : null}
        blurhash={photo.blurhash}
        label={label}
        onZoom={onZoom}
        {...fit(photo, box)}
      />
    </Pressable>
  );
}

function Thumbnail({
  photo,
  label,
  chosen,
  onPress,
}: {
  readonly photo: Photo;
  readonly label: string;
  readonly chosen: boolean;
  readonly onPress: () => void;
}) {
  const colours = useColours();
  const source = usePhotoSource(photo);
  return (
    <Touch
      aria-label={label}
      aria-selected={chosen}
      onPress={onPress}
      style={[styles.thumbnail, { borderColor: chosen ? colours.ink : "transparent" }]}
    >
      {source && <Picture source={source} style={styles.small} />}
    </Touch>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, overflow: "hidden" },
  page: { alignItems: "center", justifyContent: "center" },
  head: { position: "absolute", left: 20, right: 20, flexDirection: "row", alignItems: "center" },
  counter: { flex: 1 },
  arrow: { position: "absolute", top: "50%", marginTop: -22 },
  left: { left: 20 },
  right: { right: 20 },
  mirrored: { transform: [{ scaleX: -1 }] },
  thumbnails: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 4 },
  thumbnail: { width: 64, height: 56, borderRadius: 14, borderWidth: 2, padding: 2 },
  small: { flex: 1, borderRadius: 10 },
  problem: { borderRadius: 28, minHeight: 220 },
});

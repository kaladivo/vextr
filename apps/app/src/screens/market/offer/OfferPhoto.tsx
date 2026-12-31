import { StyleSheet, type StyleProp, View, type ViewStyle } from "react-native";
import { useI18n } from "@/i18n";
import { type LoadedPhoto, model, type Photo as ModelPhoto, usePhoto } from "@/model";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { Photo } from "@/ui/Photo";
import { Text } from "@/ui/Text";
import { useColours } from "@/ui/theme";

/** The big picture of an offer, or why there is none and what to do about it. */
export function OfferPhoto({
  photo,
  label,
  style,
}: {
  readonly photo: ModelPhoto;
  readonly label?: string;
  readonly style: StyleProp<ViewStyle>;
}) {
  const loaded = usePhoto(photo);
  if (loaded.state === "asks first" || loaded.state === "failed")
    return <NoPhoto photo={photo} loaded={loaded} style={style} />;
  const uri = loaded.state === "ready" ? loaded.uri : null;
  return <Photo source={{ uri, blurhash: photo.blurhash }} label={label} style={style} />;
}

/** True when a tap on the picture should open the viewer and not press a button on it. */
export const useIsShown = (photo: ModelPhoto | undefined) => {
  const { state } = usePhoto(photo ?? null);
  return state === "ready" || state === "loading";
};

const WORD_JOINER = "\u2060";

/** Lines break after a hyphen, but the name of a server should stay whole. */
const inOneLine = (server: string) => server.replaceAll("-", `-${WORD_JOINER}`);

function NoPhoto({
  photo,
  loaded,
  style,
}: {
  readonly photo: ModelPhoto;
  readonly loaded: Extract<LoadedPhoto, { state: "asks first" | "failed" }>;
  readonly style: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const colours = useColours();
  const failures = {
    gone: t("offerDetail.photos.gone"),
    damaged: t("offerDetail.photos.damaged"),
    offline: t("offerDetail.photos.notLoaded"),
  };
  const isForeign = loaded.state === "asks first";
  return (
    <View style={[styles.box, { backgroundColor: colours.art }, style]}>
      <Icon name={isForeign ? "server" : "camera"} size={24} colour="ink2" />
      <Text variant="meta" colour="ink2" centred style={styles.text}>
        {isForeign ? t("offerDetail.photos.serverNote", { server: inOneLine(loaded.server) }) : failures[loaded.reason]}
      </Text>
      {isForeign ? (
        <Button
          kind="ink"
          small
          label={t("offerDetail.photos.loadFrom", { server: inOneLine(loaded.server) })}
          onPress={() => model.photos.allow(photo)}
        />
      ) : (
        loaded.reason !== "gone" && (
          <Button
            kind="ink"
            small
            icon="retry"
            label={t("common.actions.retry")}
            onPress={() => model.photos.retry(photo)}
          />
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, paddingHorizontal: 20 },
  text: { maxWidth: 320 },
});

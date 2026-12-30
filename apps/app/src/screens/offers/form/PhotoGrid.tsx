import { openSettings } from "expo-linking";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type DraftId, type DraftPhoto, MAX_PHOTOS, model, type PickedPhoto } from "@/model";
import { PhotoSourceSheet } from "@/screens/shared/photos/PhotoSourceSheet";
import { choosePhotos } from "@/screens/shared/photos/pickPhotos";
import { useFileDrop } from "@/screens/shared/photos/useFileDrop";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { ErrorLine, SectionHeading } from "@/ui/Notes";
import { Text } from "@/ui/Text";
import { radius, useColours, useRoom } from "@/ui/theme";
import { Touch } from "@/ui/Touch";
import { usesMouse } from "@/ui/usesMouse";
import { PhotoTile } from "./PhotoTile";

const GAP = 8;
const FOUR_FROM = 460;

type Problem = "too large" | "unreadable" | "too many" | "no camera";

/** The photo that is dragged, and the place it would get now. */
type Drag = { readonly id: string; readonly to: number };

const orderOf = (photos: readonly DraftPhoto[], drag: Drag | null) => {
  const ids = photos.map(({ id }) => id);
  if (!drag) return ids;
  const others = ids.filter((id) => id !== drag.id);
  return [...others.slice(0, drag.to), drag.id, ...others.slice(drag.to)];
};

export function PhotoGrid({
  draftId,
  photos,
  hasFailed,
}: {
  readonly draftId: DraftId;
  readonly photos: readonly DraftPhoto[];
  readonly hasFailed: boolean;
}) {
  const { t } = useI18n();
  const { isNarrow } = useRoom();
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [problems, setProblems] = useState<readonly Problem[]>([]);
  const [isAdding, setIsAdding] = useState(false);

  const columns = isNarrow ? 2 : width >= FOUR_FROM ? 4 : 3;
  const size = (width - GAP * (columns - 1)) / columns;
  const placeOf = (index: number) => ({
    x: (index % columns) * (size + GAP),
    y: Math.floor(index / columns) * (size + GAP),
  });
  const order = orderOf(photos, drag);
  const canAdd = photos.length < MAX_PHOTOS;
  const rows = Math.ceil((photos.length + (canAdd ? 1 : 0)) / columns);

  const add = async (picked: readonly PickedPhoto[]) => {
    if (picked.length > 0) setProblems(await model.drafts.addPhotos(draftId, picked));
  };
  const room = MAX_PHOTOS - photos.length;
  const isOver = useFileDrop((picked) => void add(picked));
  const openAdd = () => (Platform.OS === "web" ? void choosePhotos(room).then(add) : setIsAdding(true));
  const addPlace = placeOf(photos.length);

  return (
    <View>
      <SectionHeading>{t("newOffer.details.photosHeading")}</SectionHeading>
      {photos.length === 0 ? (
        <AddTile onPress={openAdd} isOver={isOver} style={styles.alone} />
      ) : (
        <View
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          style={{ height: width > 0 ? rows * (size + GAP) - GAP : 0 }}
        >
          {width > 0 &&
            photos.map((photo, index) => (
              <PhotoTile
                key={photo.id}
                photo={photo}
                index={order.indexOf(photo.id)}
                total={photos.length}
                size={size}
                place={placeOf(order.indexOf(photo.id))}
                isDragged={drag?.id === photo.id}
                onDrag={(x, y) => {
                  const column = Math.min(columns - 1, Math.max(0, Math.round(x / (size + GAP))));
                  const row = Math.max(0, Math.round(y / (size + GAP)));
                  setDrag({ id: photo.id, to: Math.min(photos.length - 1, row * columns + column) });
                }}
                onDrop={() => {
                  if (drag && drag.to !== index) model.drafts.movePhoto(draftId, photo.id, drag.to);
                  setDrag(null);
                }}
                onMove={(to) => {
                  if (to >= 0 && to < photos.length) model.drafts.movePhoto(draftId, photo.id, to);
                }}
                onRemove={() => {
                  setProblems([]);
                  model.drafts.removePhoto(draftId, photo.id);
                }}
                onRetry={() => model.drafts.retryPhoto(draftId, photo.id)}
              />
            ))}
          {width > 0 && canAdd && (
            <AddTile
              onPress={openAdd}
              isOver={isOver}
              style={[styles.placed, { width: size, height: size, left: addPlace.x, top: addPlace.y }]}
            />
          )}
        </View>
      )}
      <Problems problems={problems} hasFailed={hasFailed} />
      <Hint hasPhotos={photos.length > 0} />
      <PhotoSourceSheet
        open={isAdding}
        onClose={() => setIsAdding(false)}
        title={t("newOffer.details.addPhoto")}
        limit={room}
        onPhotos={(picked) => void add(picked)}
        onDenied={() => setProblems(["no camera"])}
      />
    </View>
  );
}

function AddTile({
  onPress,
  isOver,
  style,
}: {
  readonly onPress: () => void;
  readonly isOver: boolean;
  readonly style: Parameters<typeof Touch>[0]["style"];
}) {
  const { t } = useI18n();
  const colours = useColours();
  const label = t("newOffer.details.addPhoto");
  const colour = isOver ? "onsoft" : "ink";
  return (
    <Touch
      aria-label={label}
      onPress={onPress}
      style={[
        styles.add,
        {
          backgroundColor: colours[isOver ? "soft" : "tile"],
          borderColor: isOver ? colours.ink : "transparent",
        },
        style,
      ]}
    >
      <Icon name="camera" size={24} colour={colour} />
      <Text strong centred colour={colour}>
        {label}
      </Text>
    </Touch>
  );
}

function Problems({ problems, hasFailed }: { readonly problems: readonly Problem[]; readonly hasFailed: boolean }) {
  const { t } = useI18n();
  const texts: Readonly<Record<Problem, string>> = {
    "too large": t("newOffer.details.photoTooLarge"),
    unreadable: t("everywhere.errors.notPicture"),
    "too many": t("newOffer.details.maxPhotos"),
    "no camera": t("everywhere.errors.cameraDenied"),
  };
  return (
    <>
      {[...new Set(problems)].map((problem) => (
        <ErrorLine key={problem}>{texts[problem]}</ErrorLine>
      ))}
      {problems.includes("no camera") && (
        <Button
          kind="quiet"
          small
          label={t("common.actions.openSettings")}
          onPress={() => void openSettings()}
          style={styles.settings}
        />
      )}
      {hasFailed && <ErrorLine>{t("newOffer.details.photoUploadFailed")}</ErrorLine>}
    </>
  );
}

function Hint({ hasPhotos }: { readonly hasPhotos: boolean }) {
  const { t } = useI18n();
  const parts = [
    usesMouse && t("newOffer.details.dropPhotos"),
    hasPhotos && t(usesMouse ? "newOffer.details.photoOrderMouse" : "newOffer.details.photoOrder"),
    t("newOffer.details.photosHelper"),
  ];
  return (
    <Text variant="meta" colour="ink2" style={styles.hint}>
      {parts.filter(Boolean).join(" ")}
    </Text>
  );
}

const styles = StyleSheet.create({
  add: {
    borderRadius: radius.card,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 8,
  },
  alone: { minHeight: 112 },
  placed: { position: "absolute" },
  settings: { alignSelf: "flex-start", marginTop: 8 },
  hint: { paddingTop: 10, paddingHorizontal: 4 },
});

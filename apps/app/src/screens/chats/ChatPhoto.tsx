import { useI18n } from "@/i18n";
import { type MessageRow, model, type Photo, type PickedPhoto, usePhoto } from "@/model";
import { Bubble, type BubbleProps } from "@/ui/chat/Bubble";

const TALLEST = 0.75;
const WIDEST = 1.8;

const aspectOf = ({ width, height }: Pick<Photo, "width" | "height">) =>
  width > 0 && height > 0 ? Math.min(WIDEST, Math.max(TALLEST, width / height)) : 1;

/** A photo in a message. One on a server that the app does not know loads only after a tap. */
export function ChatPhoto({
  photo,
  onOpen,
  ...bubble
}: Omit<BubbleProps, "photo" | "text" | "quiet"> & {
  readonly photo: Photo;
  readonly onOpen: ((photo: Photo) => void) | undefined;
  readonly delivery: MessageRow["delivery"];
}) {
  const { t } = useI18n();
  const loaded = usePhoto(photo);
  if (loaded.state === "asks first")
    return (
      <Bubble
        {...bubble}
        text={t("offerDetail.photos.loadFrom", { server: loaded.server })}
        note={t("offerDetail.photos.serverNote", { server: loaded.server })}
        onPress={() => model.photos.allow(photo)}
      />
    );
  if (loaded.state === "failed")
    return <Bubble {...bubble} quiet text={t("chats.chat.photoFailed")} onPress={() => model.photos.retry(photo)} />;
  const uri = loaded.state === "ready" ? loaded.uri : null;
  return (
    <Bubble
      {...bubble}
      photo={{
        source: { uri, blurhash: photo.blurhash },
        aspect: aspectOf(photo),
        label: t("chats.reveal.fields.photo"),
      }}
      onPress={bubble.onPress ?? (uri === null ? undefined : () => onOpen?.(photo))}
    />
  );
}

/** Until it is a message: the app makes it smaller and encrypts it first. */
export function SendingPhoto({ photo, maxWidth }: { readonly photo: PickedPhoto; readonly maxWidth: number }) {
  const { t } = useI18n();
  return (
    <Bubble
      mine
      delivery="sending"
      maxWidth={maxWidth}
      photo={{ source: { uri: photo.uri }, aspect: aspectOf(photo), label: t("chats.reveal.fields.photo") }}
    />
  );
}

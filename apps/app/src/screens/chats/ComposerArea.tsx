import { useIsFocused } from "expo-router";
import { type Dispatch, type RefObject, type SetStateAction, useState } from "react";
import { Platform, ScrollView, StyleSheet, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "@/i18n";
import { type Chat, MAX_PHOTOS, MAX_TEXT, model, type PickedPhoto } from "@/model";
import { PhotoSourceSheet } from "@/screens/shared/photos/PhotoSourceSheet";
import { choosePhotos } from "@/screens/shared/photos/pickPhotos";
import { useFileDrop } from "@/screens/shared/photos/useFileDrop";
import { Composer } from "@/ui/chat/Composer";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { IconButton } from "@/ui/IconButton";
import { ErrorLine } from "@/ui/Notes";
import { Photo } from "@/ui/Photo";
import { Text } from "@/ui/Text";
import { radius, space, useColours, useRoom } from "@/ui/theme";
import { TARGET, Touch } from "@/ui/Touch";
import type { DraftState } from "./draft";
import { chatName, previewWords } from "./words";

/** The middle of the cross on a photo, from its corner. */
const REMOVE_AT = 18;
/** How far its target reaches out of the photo. */
const OUTSIDE = TARGET / 2 - REMOVE_AT;

/** Everything at the bottom of an open chat: the answered message, the photos that wait, and the text. */
export function ComposerArea({
  chat,
  draft,
  fieldRef,
  onFocusChange,
  setSending,
}: {
  readonly chat: Chat;
  readonly draft: DraftState;
  readonly fieldRef: RefObject<TextInputInstance | null>;
  readonly onFocusChange: (focused: boolean) => void;
  readonly setSending: Dispatch<SetStateAction<readonly PickedPhoto[]>>;
}) {
  const { id } = chat;
  const i18n = useI18n();
  const { t } = i18n;
  const insets = useSafeAreaInsets();
  const { isLow } = useRoom();
  const [problem, setProblem] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isPicking, setIsPicking] = useState(false);
  const noCamera = t("everywhere.errors.cameraDenied");
  const { text, replyTo, photos, setText, setReplyTo, setPhotos } = draft;

  const problemWords = {
    "too large": "newOffer.details.photoTooLarge",
    unreadable: "everywhere.errors.notPicture",
    "too long": "chats.chat.tooLong",
    "no room": "chats.chat.noRoom",
  } as const;
  const add = (picked: readonly PickedPhoto[]) => {
    const readable = picked.filter(({ width }) => width > 0);
    setProblem(readable.length < picked.length ? t("everywhere.errors.notPicture") : null);
    setPhotos([...photos, ...readable].slice(0, MAX_PHOTOS));
    if (Platform.OS === "web") fieldRef.current?.focus();
  };
  const isDragging = useFileDrop(add, useIsFocused());

  /** One after the other, so that they arrive in the order they were chosen. Gives those that could not be sent. */
  const sendPhotos = async () => {
    const left: PickedPhoto[] = [];
    setPhotos([]);
    setSending(photos);
    for (const photo of photos) {
      const sent = await model.chats.sendPhoto(id, photo);
      setSending((sending) => sending.filter((other) => other !== photo));
      if (sent.ok) continue;
      left.push(photo);
      setProblem(t(problemWords[sent.reason]));
    }
    if (left.length > 0) setPhotos(left);
  };
  const send = async () => {
    // A press on the button would close the keyboard of a browser.
    if (Platform.OS === "web") fieldRef.current?.focus();
    if (text.trim().length > MAX_TEXT) return setProblem(t("chats.chat.tooLong"));
    setProblem(null);
    setText("");
    setReplyTo(null);
    if (photos.length > 0) {
      setIsSending(true);
      await sendPhotos();
      setIsSending(false);
    }
    const sent = model.chats.sendText(id, text, replyTo?.id ?? null);
    if (sent.ok || sent.reason === "empty") return;
    setProblem(t(problemWords[sent.reason]));
    setText(text);
    setReplyTo(replyTo);
  };
  const choose = () => {
    setProblem(null);
    if (Platform.OS === "web") void choosePhotos(MAX_PHOTOS).then(add);
    else setIsPicking(true);
  };

  const sender = replyTo?.mine ? t("chats.chat.you") : chatName(i18n, chat);
  return (
    <View style={{ paddingBottom: insets.bottom }}>
      {isDragging && <DropHere />}
      {replyTo && (
        <ReplyBar
          title={t("chats.chat.replyingTo", { sender })}
          text={previewWords(
            i18n,
            "text" in replyTo.content
              ? { type: "text", text: replyTo.content.text, mine: replyTo.mine }
              : { type: "photo", mine: replyTo.mine },
          )}
          onClose={() => setReplyTo(null)}
        />
      )}
      {photos.length > 0 && (
        <Waiting photos={photos} onRemove={(photo) => setPhotos(photos.filter((other) => other !== photo))} />
      )}
      {problem !== null && (
        <View style={styles.problem}>
          <ErrorLine>{problem}</ErrorLine>
          {problem === noCamera && (
            <Button
              kind="quiet"
              small
              label={t("common.actions.openSettings")}
              onPress={model.app.openSystemSettings}
              style={styles.settings}
            />
          )}
        </View>
      )}
      <View style={isLow ? undefined : styles.composer}>
        <Composer
          value={text}
          onChange={setText}
          onSend={() => void send()}
          canSend={!isSending && (text.trim() !== "" || photos.length > 0)}
          onPhoto={choose}
          onFocusChange={onFocusChange}
          fieldRef={fieldRef}
        />
      </View>
      <PhotoSourceSheet
        open={isPicking}
        onClose={() => setIsPicking(false)}
        title={t("common.a11y.attachPhoto")}
        limit={MAX_PHOTOS}
        onPhotos={add}
        onDenied={() => setProblem(noCamera)}
      />
    </View>
  );
}

function ReplyBar({
  title,
  text,
  onClose,
}: {
  readonly title: string;
  readonly text: string;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  const colours = useColours();
  return (
    <View style={styles.reply}>
      <View style={[styles.quote, { borderColor: colours.ink2 }]}>
        <Text variant="meta" strong numberOfLines={1}>
          {title}
        </Text>
        <Text variant="meta" colour="ink2" numberOfLines={1}>
          {text}
        </Text>
      </View>
      <IconButton icon="close" size={20} label={t("common.actions.cancel")} onPress={onClose} />
    </View>
  );
}

/** Photos wait here until Send, so that nothing leaves the phone by accident. */
function Waiting({
  photos,
  onRemove,
}: {
  readonly photos: readonly PickedPhoto[];
  readonly onRemove: (photo: PickedPhoto) => void;
}) {
  const { t } = useI18n();
  const colours = useColours();
  return (
    <View style={styles.waiting}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
        {photos.map((photo) => (
          <View key={photo.uri}>
            <Photo source={{ uri: photo.uri }} label={t("chats.reveal.fields.photo")} style={styles.photo} />
            <Touch aria-label={t("common.a11y.removePhoto")} onPress={() => onRemove(photo)} style={styles.remove}>
              <View style={[styles.cross, { backgroundColor: colours.page }]}>
                <Icon name="close" size={12} />
              </View>
            </Touch>
          </View>
        ))}
      </ScrollView>
      <Text variant="meta" colour="ink2" style={styles.helper}>
        {t("chats.chat.photoHelper")}
      </Text>
    </View>
  );
}

/** Over the messages while files are over the window. */
function DropHere() {
  const { t } = useI18n();
  const colours = useColours();
  return (
    <View pointerEvents="none" style={[styles.drop, { backgroundColor: colours.soft, borderColor: colours.onsoft }]}>
      <Icon name="camera" size={28} colour="onsoft" />
      <Text variant="large" strong colour="onsoft">
        {t("chats.chat.dropPhotos")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  composer: { paddingBottom: 4 },
  problem: { paddingHorizontal: space.margin, paddingBottom: 10 },
  settings: { alignSelf: "flex-start", marginTop: 8 },
  reply: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 24,
    paddingRight: 8,
    paddingTop: space.seam,
    paddingBottom: 6,
  },
  quote: { flex: 1, minWidth: 0, borderLeftWidth: 2, paddingLeft: 10 },
  waiting: { gap: 6, paddingBottom: 6 },
  photos: { gap: 8, paddingTop: OUTSIDE, paddingHorizontal: space.margin },
  helper: { paddingHorizontal: space.margin },
  photo: { width: 84, height: 84, borderRadius: radius.small },
  remove: {
    position: "absolute",
    top: -OUTSIDE,
    right: -OUTSIDE,
    width: TARGET,
    height: TARGET,
    alignItems: "center",
    justifyContent: "center",
  },
  cross: { width: 28, height: 28, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  drop: {
    position: "absolute",
    left: space.margin,
    right: space.margin,
    bottom: "100%",
    height: 220,
    marginBottom: 8,
    borderRadius: radius.card,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});

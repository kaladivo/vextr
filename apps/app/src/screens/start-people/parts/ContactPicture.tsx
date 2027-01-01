import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, useContactPicture, usePendingPictures } from "@/model";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { Button } from "@/ui/Button";
import { Initials } from "@/ui/Photo";
import { Text } from "@/ui/Text";

export function ContactPicture({ id, name, size = 44 }: { readonly id: string; readonly name: string; readonly size?: number }) {
  const uri = useContactPicture(id);
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden" }}>
      <Initials name={name} size={size} />
      {uri && <Image source={{ uri }} recyclingKey={uri} cachePolicy="memory" contentFit="cover" style={StyleSheet.absoluteFill} />}
    </View>
  );
}

export function ShowPictures({ ids }: { readonly ids: readonly string[] }) {
  const { t } = useI18n();
  const pending = usePendingPictures(ids);
  // New profiles can arrive while the sheet is open. Only ask about the ones shown.
  const [asked, setAsked] = useState<readonly string[]>([]);
  if (!pending.length && !asked.length) return null;
  const label = t("bringPeople.nostr.follows.showPictures");
  return (
    <>
      <Button small kind="text" label={label} onPress={() => setAsked(pending)} />
      <ConfirmSheet
        open={asked.length > 0}
        onClose={() => setAsked([])}
        title={label}
        body={t("bringPeople.nostr.follows.picturePrivacy")}
        confirm={label}
        onConfirm={() => model.photos.allowPictures(asked)}
      >
        <Text>{[...new Set(asked.map((url) => new URL(url).host))].join(", ")}</Text>
      </ConfirmSheet>
    </>
  );
}

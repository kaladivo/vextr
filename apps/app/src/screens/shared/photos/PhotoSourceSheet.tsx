import { useI18n } from "@/i18n";
import type { PickedPhoto } from "@/model";
import { Joined } from "@/ui/Joined";
import { SettingsRow } from "@/ui/Row";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { choosePhotos, takePhoto } from "./pickPhotos";

type SourcesProps = {
  readonly limit: number;
  readonly onPhotos: (photos: readonly PickedPhoto[]) => void;
  readonly onDenied: () => void;
};

/** On a phone: the camera or the library. */
export function PhotoSourceSheet({
  open,
  onClose,
  title,
  ...sources
}: SourcesProps & { readonly open: boolean; readonly onClose: () => void; readonly title: string }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <Sources {...sources} />
    </Sheet>
  );
}

function Sources({ limit, onPhotos, onDenied }: SourcesProps) {
  const { t } = useI18n();
  const close = useCloseSheet();
  const take = () => void takePhoto().then((taken) => (taken === "not allowed" ? onDenied() : onPhotos(taken)));
  const choose = () => void choosePhotos(limit).then(onPhotos);
  return (
    <Joined>
      <SettingsRow icon="camera" label={t("newOffer.details.takePhoto")} onPress={() => close(take)} />
      <SettingsRow icon="item" label={t("newOffer.details.chooseLibrary")} onPress={() => close(choose)} />
    </Joined>
  );
}

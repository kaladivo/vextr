import { usePhoto } from "@/model";
import type { Photo } from "@/model/shared";
import type { PhotoSource } from "@/ui/Photo";

/** A photo of the model for the pictures in `src/ui`. Loads while the component is mounted, the blurhash shows until then. */
export const usePhotoSource = (photo: Photo | null): PhotoSource | null => {
  const loaded = usePhoto(photo);
  return photo && { uri: loaded.state === "ready" ? loaded.uri : null, blurhash: photo.blurhash };
};

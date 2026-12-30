import type { Photo } from "@/model";
import { ClubPicture } from "@/ui/Photo";
import { usePhotoSource } from "./usePhotoSource";

/** The picture of a club of the model, or its first letter. */
export function ModelClubPicture({
  name,
  picture,
  size = 40,
}: {
  readonly name: string;
  readonly picture: Photo | null;
  readonly size?: number;
}) {
  return <ClubPicture name={name} source={usePhotoSource(picture)} size={size} />;
}

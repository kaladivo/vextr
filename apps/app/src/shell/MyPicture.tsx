import { useMe } from "@/model";
import { usePhotoSource } from "@/screens/shared/usePhotoSource";
import { HiddenAvatar } from "@/ui/people/HiddenPerson";
import { you } from "@/ui/people/look";
import { RoundPhoto } from "@/ui/Photo";

/** My photo, or the person with the orange hat until there is one. */
export function MyPicture({ size = 32 }: { readonly size?: number }) {
  const photo = usePhotoSource(useMe().photo);
  return photo ? <RoundPhoto source={photo} size={size} /> : <HiddenAvatar look={you} size={size} />;
}

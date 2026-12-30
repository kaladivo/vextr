import type { ChatPerson } from "@/model";
import { HiddenAvatar } from "@/ui/people/HiddenPerson";
import { lookOf } from "@/ui/people/look";
import { Initials, RoundPhoto } from "@/ui/Photo";
import { usePhotoSource } from "./usePhotoSource";

/** The other side of a chat: hidden, or with a face once they showed it. */
export function PersonPicture({ person, size = 44 }: { readonly person: ChatPerson; readonly size?: number }) {
  const photo = usePhotoSource(person.known?.photo ?? null);
  if (photo) return <RoundPhoto source={photo} size={size} />;
  const name = person.known?.name;
  return name ? <Initials name={name} size={size} /> : <HiddenAvatar look={lookOf(person.avatar)} size={size} />;
}

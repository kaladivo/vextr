import { useI18n } from "@/i18n";
import type { FriendRow } from "@/model";

/** The second line of a friend: how I know them, or what stands between us. */
export const useFriendNote = () => {
  const { t, format } = useI18n();
  return ({ sources, isWaiting, leftOut }: Pick<FriendRow, "sources" | "isWaiting" | "leftOut">) => {
    if (isWaiting) return t("people.friendDetail.notAddedYou");
    if (leftOut) return t("bringPeople.contacts.picker.leftOut");
    const names = sources.map((source) => t(`people.sources.${source}`));
    // Format.terms would write "Phone and nostr", but these are names.
    return format.list(names);
  };
};

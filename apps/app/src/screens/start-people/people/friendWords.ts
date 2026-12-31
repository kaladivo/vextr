import { useI18n } from "@/i18n";
import type { FriendRow } from "@/model";

/** Whoever showed me a code wants me as a friend, and only has to open the app. The others may not even know my number. */
export const waitingKey = (sources: FriendRow["sources"]) =>
  sources.includes("qr") ? "people.friendDetail.notOpenedYet" : "people.friendDetail.noAnswerYet";

/** The second line of a friend: how I know them, or what stands between us. */
export const useFriendNote = () => {
  const { t, format } = useI18n();
  return ({ sources, isWaiting, leftOut }: Pick<FriendRow, "sources" | "isWaiting" | "leftOut">) => {
    if (isWaiting) return t(waitingKey(sources));
    if (leftOut) return t("bringPeople.contacts.picker.leftOut");
    const names = sources.map((source) => t(`people.sources.${source}`));
    // Format.terms would write "Phone and nostr", but these are names.
    return format.list(names);
  };
};

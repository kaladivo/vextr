import type { ListRenderItemInfo } from "@shopify/flash-list";
import { memo } from "react";
import { useI18n } from "@/i18n";
import { type ClubRow as Club, type ConnectingRow, type FriendRow as Friend, model } from "@/model";
import { ModelClubPicture } from "@/screens/shared/ModelClubPicture";
import { useDetail } from "@/shell/navigation";
import { PersonRow } from "@/ui/PersonRows";
import { Initials } from "@/ui/Photo";
import { useRoom } from "@/ui/theme";
import { SwitchPerson } from "../parts/SwitchPerson";
import { useFriendNote } from "./friendWords";

const useOpenRow = (detail: "friend" | "club", id: string) => {
  const { isWide } = useRoom();
  const { openId, open, hrefOf } = useDetail(detail);
  return { selected: isWide ? openId === id : undefined, href: hrefOf(id), onPress: () => open(id) };
};

export const FriendRow = memo(function FriendRow({ friend }: { readonly friend: Friend }) {
  const friendNote = useFriendNote();
  return (
    <PersonRow
      picture={<Initials name={friend.name} />}
      name={friend.name}
      note={friendNote(friend)}
      {...useOpenRow("friend", friend.id)}
    />
  );
});

export const ClubRow = memo(function ClubRow({ club: { id, name, picture } }: { readonly club: Club }) {
  return (
    <PersonRow
      picture={<ModelClubPicture name={name} picture={picture} size={44} />}
      name={name}
      {...useOpenRow("club", id)}
    />
  );
});

const setInUse = (id: string, isInUse: boolean) => model.people.leaveOut(id, !isInUse);

export function ConnectingPerson({ person: { id, name, number, leftOut } }: { readonly person: ConnectingRow }) {
  const { t } = useI18n();
  return (
    <SwitchPerson
      id={id}
      name={name}
      note={leftOut ? t("bringPeople.contacts.picker.leftOut") : number}
      on={!leftOut}
      spokenLabel={t("bringPeople.contacts.picker.includeA11y", { name })}
      onChange={setInUse}
    />
  );
}

export const renderFriend = ({ item }: ListRenderItemInfo<Friend>) => <FriendRow friend={item} />;
export const renderConnecting = ({ item }: ListRenderItemInfo<ConnectingRow>) => <ConnectingPerson person={item} />;

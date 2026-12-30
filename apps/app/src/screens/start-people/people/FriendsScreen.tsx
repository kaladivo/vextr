import { useState } from "react";
import { useI18n } from "@/i18n";
import { useFriends } from "@/model";
import { renderFriend } from "./peopleRows";
import { PersonList } from "./PersonList";

export function FriendsScreen() {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  return (
    <PersonList
      title={t("people.friendsHeading")}
      searchLabel={t("people.searchPlaceholder")}
      search={search}
      onSearch={setSearch}
      persons={useFriends(search)}
      renderPerson={renderFriend}
    />
  );
}

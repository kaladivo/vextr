import { useState } from "react";
import { useI18n } from "@/i18n";
import { useConnecting, usePeople } from "@/model";
import { Text } from "@/ui/Text";
import { renderConnecting } from "./peopleRows";
import { PersonList } from "./PersonList";

export function ConnectingScreen() {
  const { t } = useI18n();
  const { connecting } = usePeople();
  const [search, setSearch] = useState("");
  return (
    <PersonList
      title={t("people.connecting.heading")}
      searchLabel={t("people.connecting.searchPlaceholder")}
      search={search}
      onSearch={setSearch}
      persons={useConnecting(search)}
      renderPerson={renderConnecting}
    >
      <Text colour="ink2">{t("people.connecting.leaveOutNote")}</Text>
      <Text variant="meta" strong aria-live="polite">
        {t("people.connecting.count", { count: connecting })}
      </Text>
    </PersonList>
  );
}

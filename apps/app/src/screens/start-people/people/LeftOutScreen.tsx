import { useState } from "react";
import { useI18n } from "@/i18n";
import { type NamedPerson, model, useAudience } from "@/model";
import { matches } from "@/model/search";
import { Text } from "@/ui/Text";
import { SwitchPerson } from "../parts/SwitchPerson";
import { PersonList } from "./PersonList";

const setInUse = (id: string, isInUse: boolean) => model.people.leaveOut(id, !isInUse);

/** Friends and contacts who were left out when the page opened, so that a wrong tap can be taken back. */
export function LeftOutScreen() {
  const { t } = useI18n();
  const { leftOut } = useAudience();
  const [people] = useState(leftOut);
  const [search, setSearch] = useState("");
  const stillOut = new Set(leftOut.map(({ id }) => id));
  const renderPerson = ({ item: { id, name } }: { readonly item: NamedPerson }) => (
    <SwitchPerson
      id={id}
      name={name}
      note={t(stillOut.has(id) ? "bringPeople.contacts.picker.leftOut" : "newOffer.audience.leftOutPage.included")}
      on={!stillOut.has(id)}
      spokenLabel={t("bringPeople.contacts.picker.includeA11y", { name })}
      onChange={setInUse}
    />
  );
  return (
    <PersonList
      title={t("newOffer.audience.excludedHeading")}
      searchLabel={t("bringPeople.contacts.picker.searchPlaceholder")}
      search={search}
      onSearch={setSearch}
      persons={people.filter(({ name }) => matches(search, [name]))}
      renderPerson={renderPerson}
    >
      <Text colour="ink2">{t("newOffer.audience.leftOutPage.note")}</Text>
    </PersonList>
  );
}

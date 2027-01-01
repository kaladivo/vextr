import { memo } from "react";
import { PersonRow } from "@/ui/PersonRows";
import { ContactPicture } from "./ContactPicture";

/** A person of a long list that can be turned on and off. Memoized, so give it texts and one function for all rows. */
export const SwitchPerson = memo(function SwitchPerson({
  id,
  name,
  note,
  on,
  spokenLabel,
  onChange,
}: {
  readonly id: string;
  readonly name: string;
  readonly note: string;
  readonly on: boolean;
  readonly spokenLabel: string;
  readonly onChange: (id: string, on: boolean) => void;
}) {
  return (
    <PersonRow
      picture={<ContactPicture id={id} name={name} />}
      name={name}
      note={note}
      on={on}
      spokenLabel={spokenLabel}
      onPress={() => onChange(id, !on)}
    />
  );
});

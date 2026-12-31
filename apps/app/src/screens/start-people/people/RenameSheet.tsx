import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { MAX_NICKNAME } from "../bring/NewFriendFields";
import { nameInput } from "../parts/nameInput";

const useSave = (name: string, onSave: (name: string) => void) => {
  const close = useCloseSheet();
  const cleaned = name.trim();
  return { close, canSave: cleaned !== "", save: () => close(() => onSave(cleaned)) };
};

type Props = {
  readonly name: string;
  readonly onSave: (name: string) => void;
};

function Buttons({ name, onSave }: Props) {
  const { t } = useI18n();
  const { close, canSave, save } = useSave(name, onSave);
  return (
    <>
      <Button label={t("common.actions.save")} disabled={!canSave} onPress={save} />
      <Button kind="text" label={t("common.actions.cancel")} onPress={() => close()} />
    </>
  );
}

function NameField({ name, onSave, onChange }: Props & { readonly onChange: (name: string) => void }) {
  const { t } = useI18n();
  const { canSave, save } = useSave(name, onSave);
  return (
    <View style={styles.field}>
      <Field
        label={t("people.friendDetail.nicknameLabel")}
        placeholder={t("people.friendDetail.nicknamePlaceholder")}
        value={name}
        onChange={onChange}
        maxLength={MAX_NICKNAME}
        autoFocus
        {...nameInput}
        enterKeyHint="done"
        onSubmitEditing={() => canSave && save()}
      />
    </View>
  );
}

export function RenameSheet({
  open,
  current,
  onClose,
  onSave,
}: {
  readonly open: boolean;
  readonly current: string;
  readonly onClose: () => void;
  readonly onSave: (name: string) => void;
}) {
  const { t } = useI18n();
  const [typed, setTyped] = useState<string | null>(null);
  const name = typed ?? current;
  return (
    <Sheet
      open={open}
      onClose={() => {
        setTyped(null);
        onClose();
      }}
      title={t("people.friendDetail.rename")}
      footer={<Buttons name={name} onSave={onSave} />}
    >
      <NameField name={name} onSave={onSave} onChange={setTyped} />
    </Sheet>
  );
}

const styles = StyleSheet.create({ field: { paddingBottom: 12 } });

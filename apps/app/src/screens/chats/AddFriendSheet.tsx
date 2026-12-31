import { useState } from "react";
import { useI18n } from "@/i18n";
import { type Id, model } from "@/model";
import { Button } from "@/ui/Button";
import { Field } from "@/ui/Field";
import { ErrorLine } from "@/ui/Notes";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { celebrate } from "./useTrade";
import { firstName } from "@/i18n/words";

const problems = {
  "already friends": "chats.reveal.alreadyFriends",
  blocked: "bringPeople.qr.errors.blocked",
  "needs phone or npub": "everywhere.errors.unexpected",
} as const;

/** The name is only for me, so it can be changed. */
export function AddFriendSheet({
  chatId,
  name,
  open,
  onClose,
}: {
  readonly chatId: Id;
  readonly name: string | null;
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  const [typed, setTyped] = useState(name ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const add = () => {
    const added = model.reveal.addAsFriend(chatId, typed);
    if (added.ok) return true;
    setProblem(t(problems[added.reason]));
    return false;
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={
        name
          ? t("chats.reveal.postReveal.addFriendTitle", { name: firstName(name) })
          : t("chats.reveal.postReveal.addFriendButton")
      }
      intro={t("chats.reveal.postReveal.addFriendBody")}
      footer={<Add disabled={typed.trim() === ""} onAdd={add} />}
    >
      <Field label={t("chats.reveal.fields.name")} value={typed} onChange={setTyped} maxLength={60} />
      {problem && <ErrorLine>{problem}</ErrorLine>}
    </Sheet>
  );
}

function Add({ disabled, onAdd }: { readonly disabled: boolean; readonly onAdd: () => boolean }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <>
      <Button
        label={t("chats.reveal.postReveal.addFriendButton")}
        disabled={disabled}
        onPress={() => {
          if (!onAdd()) return;
          celebrate();
          close();
        }}
      />
      <Button kind="text" label={t("common.actions.cancel")} onPress={() => close()} />
    </>
  );
}

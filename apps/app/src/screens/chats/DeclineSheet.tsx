import { useState } from "react";
import { useI18n } from "@/i18n";
import { type Id, model } from "@/model";
import { Field } from "@/ui/Field";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";

/** Says no to a request, with or without a reason. */
export function DeclineSheet({ chatId, onClose }: { readonly chatId: Id | null; readonly onClose: () => void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  return (
    <ConfirmSheet
      open={chatId !== null}
      onClose={onClose}
      title={t("chats.request.declineSheet.title")}
      confirm={t("chats.request.declineSheet.confirm")}
      danger
      onConfirm={() => {
        if (chatId !== null) model.chats.decline(chatId, reason);
      }}
    >
      <Field
        label={t("chats.request.declineSheet.reasonLabel")}
        placeholder={t("chats.request.declineSheet.reasonPlaceholder")}
        value={reason}
        onChange={setReason}
        maxLength={200}
        multiline
      />
    </ConfirmSheet>
  );
}

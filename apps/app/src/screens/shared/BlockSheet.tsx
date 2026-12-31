import { useI18n } from "@/i18n";
import { type Chat, model } from "@/model";
import { ConfirmSheet } from "./ConfirmSheet";

type Props = { readonly open: boolean; readonly onClose: () => void; readonly chat: Chat };

/** For a friend who proved in the chat who they are. */
export const useFriendToo = (chat: Chat | null) => {
  const { t } = useI18n();
  return chat?.reveal.friendship === "friends" ? t("chats.chat.blockConfirm.friendToo") : null;
};

export function BlockSheet({ open, onClose, chat }: Props) {
  const { t } = useI18n();
  const friendToo = useFriendToo(chat);
  const body = t(chat.offer.mine ? "chats.chat.blockConfirm.bodyMine" : "chats.chat.blockConfirm.body");
  return (
    <ConfirmSheet
      open={open}
      onClose={onClose}
      title={t("chats.chat.blockConfirm.title")}
      body={[body, friendToo].filter(Boolean).join(" ")}
      confirm={t("chats.chat.blockConfirm.confirm")}
      danger
      onConfirm={() => model.chats.block(chat.id)}
    />
  );
}

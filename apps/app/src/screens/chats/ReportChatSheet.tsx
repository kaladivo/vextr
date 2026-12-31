import { useI18n } from "@/i18n";
import { type Chat, type MessageContent, model, useMessages, useOffer } from "@/model";
import type { Reported } from "@/screens/shared/reportMail";
import { reportedOffer, ReportSheet } from "@/screens/shared/ReportSheet";

const reportedMessage = (content: MessageContent): Reported => ({
  type: "message",
  text: "text" in content ? content.text : "",
  photos: content.type === "photo" ? model.photos.addressesOf(content.photo) : [],
});

/** About a message, or without one about the whole chat: their offer, or what they asked me. */
export function ReportChatSheet({
  chat: { id, offer },
  message,
  open,
  onClose,
}: {
  readonly chat: Chat;
  readonly message?: MessageContent;
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  const i18n = useI18n();
  const page = useOffer(offer.id);
  const request = useMessages(id).find(({ content }) => content.type === "request")?.content;
  const about = message ?? (offer.mine ? request : undefined);
  return (
    <ReportSheet
      open={open}
      onClose={onClose}
      title={i18n.t(message ? "report.titleMessage" : "report.titlePerson")}
      offerId={offer.mine ? null : offer.id}
      reported={
        about ? reportedMessage(about) : reportedOffer(i18n, offer, page.state === "ready" ? page.offer.photos : [])
      }
      onReport={(reason) => model.chats.report(id, reason)}
      onUndo={() => model.chats.unblock(id)}
    />
  );
}

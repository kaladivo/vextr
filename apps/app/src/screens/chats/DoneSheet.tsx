import { useState } from "react";
import { useI18n } from "@/i18n";
import { type Chat, model } from "@/model";
import { Button } from "@/ui/Button";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { celebrate } from "./useTrade";

/** Asks whether both sides have what they agreed on, says thanks, and offers to end my own offer. */
export function DoneSheet({
  chat: { id, offer, trade },
  open,
  onClose,
}: {
  readonly chat: Chat;
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  const [isDone, setIsDone] = useState(trade.state === "done");
  const canEnd = offer.mine && offer.status === "active";
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t(isDone ? "chats.trade.done.title" : "chats.trade.doneConfirm.title")}
      intro={
        isDone
          ? [t("chats.trade.done.body"), canEnd && t("chats.trade.done.endOfferPrompt")].filter(Boolean).join(" ")
          : t("chats.trade.doneConfirm.body")
      }
      footer={
        isDone ? (
          <Thanks canEnd={canEnd} onEnd={() => model.offers.end(offer.id)} />
        ) : (
          <Question
            onConfirm={() => {
              model.chats.markDone(id);
              setIsDone(true);
              celebrate();
            }}
          />
        )
      }
    />
  );
}

function Question({ onConfirm }: { readonly onConfirm: () => void }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <>
      <Button label={t("chats.trade.doneConfirm.confirm")} onPress={onConfirm} />
      <Button kind="text" label={t("common.actions.cancel")} onPress={() => close()} />
    </>
  );
}

function Thanks({ canEnd, onEnd }: { readonly canEnd: boolean; readonly onEnd: () => void }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  if (!canEnd) return <Button label={t("common.actions.done")} onPress={() => close()} />;
  return (
    <>
      <Button label={t("chats.trade.done.endOffer")} onPress={() => close(onEnd)} />
      <Button kind="text" label={t("chats.trade.done.keepOpen")} onPress={() => close()} />
    </>
  );
}

import { useState } from "react";
import { useI18n } from "@/i18n";
import { type Id, model } from "@/model";

/** What was typed for each offer. It outlives the sheet, so closing it or resizing the window loses nothing. */
const typedTexts = new Map<Id, string>();

export const useRequest = (offerId: Id) => {
  const { t } = useI18n();
  const [text, setText] = useState(typedTexts.get(offerId) ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const problems = {
    empty: t("offerDetail.footer.requestEmptyError"),
    "too long": t("offerDetail.footer.requestTooLong"),
    "offer ended": t("offerDetail.footer.endedNote"),
    hidden: t("offerDetail.footer.hiddenByYouNote"),
    "cooling down": t("offerDetail.footer.requestFailedError"),
    "already talking": t("offerDetail.footer.alreadyTalkingNote"),
  };
  return {
    text,
    problem,
    change: (next: string) => {
      typedTexts.set(offerId, next);
      setText(next);
      setProblem(null);
    },
    /** Gives the new chat to `onSent`. */
    send: (onSent: (chatId: Id) => void) => {
      const outcome = model.market.request(offerId, text);
      if (!outcome.ok) return setProblem(problems[outcome.reason]);
      typedTexts.delete(offerId);
      onSent(outcome.value);
    },
  };
};

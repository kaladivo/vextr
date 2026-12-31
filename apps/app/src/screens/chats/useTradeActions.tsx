import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { type Chat, model } from "@/model";
import { DoneSheet } from "./DoneSheet";
import { type Notice, useCalendar, useTrade } from "./useTrade";

/** What the trade shows and does on the page of a chat, for the block and for the column beside the messages. */
export const useTradeActions = (chat: Chat) => {
  const router = useRouter();
  const [isFinishing, setIsFinishing] = useState(false);
  const { state, lines, changed, agreeLabel, agree, keepAgreed, hasTime, canBeDone, problem, forgetProblem } = useTrade(chat);
  const calendar = useCalendar(chat.id);
  const params = { id: chat.id };
  const propose = () => router.push({ pathname: "/chat/[id]/propose", params });
  const { offer } = chat;

  const notice: Notice | null = problem === null ? calendar.notice : { text: problem, isError: true };
  const sheet: ReactNode = <DoneSheet chat={chat} open={isFinishing} onClose={() => setIsFinishing(false)} />;
  return {
    summary: {
      state,
      unsent: chat.unsent.trade,
      lines,
      agreeLabel,
      onAgree: agree,
      onSuggest: propose,
      onKeep: keepAgreed,
      canWait: chat.reveal.question.state === "they asked",
      onOpen: state === "nothingYet" ? propose : () => router.push({ pathname: "/chat/[id]/trade", params }),
      onCalendar: hasTime ? calendar.add : undefined,
      onDone: canBeDone ? () => setIsFinishing(true) : undefined,
      onEndOffer: offer.mine && offer.status === "active" ? () => model.offers.end(offer.id) : undefined,
    },
    changed,
    /** The strip has no room for the reveal, so the sheet shows it. */
    onReview:
      state === "nothingYet"
        ? propose
        : () => router.push({ pathname: "/chat/[id]/trade", params: { ...params, reveal: "1" } }),
    notice,
    forgetNotice: () => {
      forgetProblem();
      calendar.forget();
    },
    sheet,
  };
};

export type TradeActions = ReturnType<typeof useTradeActions>;

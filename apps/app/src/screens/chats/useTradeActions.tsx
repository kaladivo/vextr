import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { type Chat, model } from "@/model";
import { DoneSheet } from "./DoneSheet";
import { type Notice, useCalendar, useTrade } from "./useTrade";

/** What the trade shows and does on the page of a chat, for the block and for the column beside the messages. */
export const useTradeActions = (chat: Chat) => {
  const router = useRouter();
  const [isFinishing, setIsFinishing] = useState(false);
  const { state, lines, changed, agreeLabel, agree, hasTime, problem, forgetProblem } = useTrade(chat);
  const calendar = useCalendar(chat.id);
  const params = { id: chat.id };
  const propose = () => router.push({ pathname: "/chat/[id]/propose", params });
  const { offer } = chat;

  const notice: Notice | null = problem === null ? calendar.notice : { text: problem, isError: true };
  const sheet: ReactNode = <DoneSheet chat={chat} open={isFinishing} onClose={() => setIsFinishing(false)} />;
  return {
    summary: {
      state,
      lines,
      agreeLabel,
      onAgree: agree,
      onOpen: state === "nothingYet" ? propose : () => router.push({ pathname: "/chat/[id]/trade", params }),
      onCalendar: hasTime ? calendar.add : undefined,
      onDone: () => setIsFinishing(true),
      onEndOffer: offer.mine && offer.status === "active" ? () => model.offers.end(offer.id) : undefined,
    },
    changed,
    onSuggest: propose,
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

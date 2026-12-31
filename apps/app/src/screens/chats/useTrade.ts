import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { useI18n } from "@/i18n";
import { agreeWords, termLines, tradeState } from "@/i18n/tradeWords";
import { type Chat, model, type Seconds, useRate } from "@/model";
import { useIsSettled } from "@/ui/useIsSettled";

/** Nobody reads new terms faster, in milliseconds. */
const READING = 1500;

const DEFAULT_CURRENCY = "CZK";

export const currencyOf = ({ offer, trade }: Pick<Chat, "offer" | "trade">) => {
  if (trade.state !== "none" && trade.terms.price) return trade.terms.price.currency;
  return "currency" in offer.price ? offer.price.currency : DEFAULT_CURRENCY;
};

export const celebrate = () => {
  if (Platform.OS !== "web") void notificationAsync(NotificationFeedbackType.Success);
};

/** The longest a timer can wait. */
const LONGEST = 2 ** 31 - 1;

/** Turns true at that moment, also while the page stays open. */
const useHasPassed = (time: Seconds | null) => {
  const [now, setNow] = useState(Date.now);
  const left = time === null ? 0 : time * 1000 - now;
  useEffect(() => {
    if (time === null || left <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(time * 1000 - Date.now(), LONGEST));
    return () => clearTimeout(timer);
  }, [time, left]);
  return left <= 0;
};

/** The trade of a chat in words, for the block, the strip, the column beside the messages and the sheet. */
export const useTrade = (chat: Chat) => {
  const i18n = useI18n();
  const { t } = useI18n();
  const { trade } = chat;
  const rate = useRate(currencyOf(chat));
  const [problem, setProblem] = useState<string | null>(null);
  const isRead = useIsSettled(trade.state === "none" ? "" : trade.id, READING);
  const terms = trade.state === "none" ? null : trade.terms;
  const time = terms?.time ?? null;
  const isOver = useHasPassed(time);
  const agreedBefore = trade.state === "changed" && trade.changed.length > 0 ? trade.previous : null;
  const lines = termLines(i18n, chat, rate.state === "known" ? rate.perBitcoin : null);
  return {
    state: tradeState(trade),
    lines,
    changed: lines.filter(({ changed }) => changed).map(({ label }) => label),
    agreeLabel: agreeWords(i18n, terms ?? { price: null, time: null }),
    hasTime: time !== null,
    canBeDone: time === null || isOver,
    /** Somebody else's change came at the same moment. */
    problem,
    forgetProblem: () => setProblem(null),
    agree: () => {
      if (trade.state === "none") return;
      const isAgreed = isRead() && model.chats.agree(chat.id, trade.id).ok;
      setProblem(isAgreed ? null : t("chats.trade.termsChanged"));
      if (isAgreed) celebrate();
    },
    keepAgreed: agreedBefore ? () => void model.chats.propose(chat.id, agreedBefore) : undefined,
  };
};

export type TradeView = ReturnType<typeof useTrade>;

export type Notice = { readonly text: string; readonly isError: boolean };

/** Puts the meeting into the calendar and says how it went. */
export const useCalendar = (chatId: string) => {
  const { t } = useI18n();
  const [notice, setNotice] = useState<Notice | null>(null);
  const add = async () => {
    const added = await model.chats.addToCalendar(chatId, t("chats.trade.calendarTitle"));
    const reasons = {
      denied: t("chats.trade.calendar.denied"),
      unavailable: t("chats.trade.calendar.unavailable"),
      "no time": t("chats.trade.sheet.timePlaceholder"),
    };
    setNotice(
      added.ok
        ? { text: t("chats.trade.calendar.added"), isError: false }
        : { text: reasons[added.reason], isError: true },
    );
  };
  return { notice, add: () => void add(), forget: () => setNotice(null) };
};

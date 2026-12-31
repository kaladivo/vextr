import { useRouter } from "expo-router";
import { type I18n, useI18n } from "@/i18n";
import type { Chat } from "@/model";
import { PersonPicture } from "@/screens/shared/PersonPicture";
import { deliveryWords } from "@/ui/chat/Bubble";
import { RevealRow } from "@/ui/chat/Trade";
import { Icon } from "@/ui/Icon";
import { TodoDot } from "@/ui/Notes";
import { tradeState } from "@/i18n/tradeWords";
import { firstName } from "@/i18n/words";

type Line = {
  readonly text: string;
  readonly picture?: "todo" | "time" | "person";
  readonly action?: string;
  readonly page?: "reveal" | "revealed";
};

/** Their question comes first, then what I already know about them. */
const lineOf = (i18n: I18n, { reveal: { question, theirs }, unsent }: Chat): Line => {
  const { t } = i18n;
  const waiting = deliveryWords(i18n, unsent.reveal);
  const view = { action: t("chats.trade.pinned.waitingAction"), page: "revealed" } as const;
  if (question.state === "they asked")
    return {
      text: t("chats.reveal.incoming.title"),
      picture: "todo",
      action: t("chats.trade.pinned.reviewAction"),
      page: "reveal",
    };
  if (theirs)
    return {
      text: theirs.name ? t("chats.reveal.thisIs", { name: firstName(theirs.name) }) : t("chats.reveal.revealed.title"),
      picture: "person",
      ...view,
    };
  switch (question.state) {
    case "you asked":
      return { text: waiting ? `${t("chats.reveal.incoming.title")} · ${waiting}` : t("chats.reveal.waiting"), picture: "time", ...view, page: "reveal" };
    case "waiting for theirs":
      return { text: waiting ?? t("chats.reveal.waitingTitle"), picture: "time", ...view };
    default:
      return {
        text: t(question.state === "they declined" ? "chats.reveal.declined" : "chats.reveal.bothHidden"),
        action: t("chats.reveal.button"),
        page: "reveal",
      };
  }
};

/** Terms that wait for my answer come before their question. */
const isNext = ({ trade, reveal }: Chat) =>
  reveal.question.state === "they asked" && !["theyProposed", "changed"].includes(tradeState(trade));

/** Whether we know each other, and the next step to it. A row of its own below the trade. */
export function RevealLine({
  chat,
  beforeOpen = (open) => open(),
}: {
  readonly chat: Chat;
  /** Lets a sheet slide away first. */
  readonly beforeOpen?: (open: () => void) => void;
}) {
  const router = useRouter();
  const { text, picture, action, page } = lineOf(useI18n(), chat);
  const pictures = {
    todo: <TodoDot />,
    time: <Icon name="time" size={20} colour="ink2" />,
    person: <PersonPicture person={chat.person} size={28} />,
  };
  return (
    <RevealRow
      text={text}
      strong={picture === "todo"}
      main={isNext(chat)}
      {...(picture && { picture: pictures[picture] })}
      {...(page && {
        action,
        onPress: () => beforeOpen(() => router.push({ pathname: `/chat/[id]/${page}`, params: { id: chat.id } })),
      })}
    />
  );
}

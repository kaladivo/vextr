import { useRouter } from "expo-router";
import { useState } from "react";
import { useI18n } from "@/i18n";
import { firstName } from "@/i18n/words";
import { type Chat, model, useMessages } from "@/model";
import { PersonPicture } from "@/screens/shared/PersonPicture";
import { useDetailBack } from "@/shell/navigation";
import { ChatHeader } from "@/ui/Header";
import { type Anchor, Menu, type MenuItem } from "@/ui/Menu";
import { Sheet } from "@/ui/sheet";
import { lookOf } from "@/ui/people/look";
import { AskFriendSheet, type FriendToAsk } from "@/screens/shared/AskFriendSheet";
import { BlockSheet } from "@/screens/shared/BlockSheet";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { ReportChatSheet } from "./ReportChatSheet";
import { friendToAsk } from "@/screens/shared/Connections";
import { ChatConnections } from "./Connections";
import { SafetySheet, safetyTitle } from "./Safety";
import { chatName, dayWords, offerLine } from "./words";

export const useOpenOffer = ({ mine, id }: Chat["offer"]) => {
  const router = useRouter();
  return () => router.push({ pathname: mine ? "/my-offer/[id]" : "/offer/[id]", params: { id } });
};

type Page = "connection" | "safety" | "leave" | "report" | "block";

/** The header with everything that belongs to its menu. */
export function ChatTop({ chat }: { readonly chat: Chat }) {
  const i18n = useI18n();
  const { t } = i18n;
  const back = useDetailBack("/chats");
  const openOffer = useOpenOffer(chat.offer);
  const [first] = useMessages(chat.id);
  const [menu, setMenu] = useState<Anchor | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [asked, setAsked] = useState<FriendToAsk | null>(null);
  const { id, person, offer, phase, connections, safety } = chat;
  const isRequest = phase.type === "asked me";
  const friend = friendToAsk(connections);
  const name = person.known?.name ?? null;
  const close = () => setPage(null);

  const items: readonly (MenuItem | false)[] = [
    { icon: "market", label: t("chats.chat.viewOffer"), onPress: openOffer },
    connections.length > 0 && {
      icon: "people",
      label: t("market.filters.connection.label"),
      onPress: () => setPage("connection"),
    },
    friend !== null && {
      icon: "message",
      label: t("offerDetail.connection.askNamed", { name: firstName(friend.name) }),
      onPress: () => setAsked(friend),
    },
    phase.type === "open" && { icon: "help", label: t(safetyTitle(safety)), onPress: () => setPage("safety") },
    phase.type === "open" && {
      icon: "close",
      label: t("chats.chat.leaveChat"),
      danger: true,
      onPress: () => setPage("leave"),
    },
    { icon: "alert", label: t("chats.chat.report"), danger: true, onPress: () => setPage("report") },
    phase.type !== "blocked" && {
      icon: "hidden",
      label: t("chats.chat.blockPerson"),
      danger: true,
      onPress: () => setPage("block"),
    },
  ];
  return (
    <>
      <ChatHeader
        look={lookOf(person.avatar)}
        photo={person.known && <PersonPicture person={person} />}
        name={isRequest ? t("chats.request.receivedLabel") : chatName(i18n, chat)}
        about={isRequest && first ? dayWords(i18n, first.at) : offerLine(i18n, offer)}
        onBack={back}
        onOpen={openOffer}
        onMore={setMenu}
      />
      <Menu
        open={menu !== null}
        anchor={menu}
        onClose={() => setMenu(null)}
        title={chatName(i18n, chat)}
        items={items.filter((item) => item !== false)}
      />
      <Sheet open={page === "connection"} onClose={close} title={t("market.filters.connection.label")}>
        <ChatConnections
          chat={chat}
          onAsk={(someone) => {
            close();
            setAsked(someone);
          }}
        />
      </Sheet>
      <SafetySheet tips={safety} open={page === "safety"} onClose={close} />
      <ConfirmSheet
        open={page === "leave"}
        onClose={close}
        title={t("chats.chat.leaveConfirm.title")}
        body={t("chats.chat.leaveConfirm.body")}
        confirm={t("chats.chat.leaveConfirm.confirm")}
        danger
        onConfirm={() => model.chats.leave(id)}
      />
      <ReportChatSheet chat={chat} open={page === "report"} onClose={close} />
      <BlockSheet chat={chat} open={page === "block"} onClose={close} />
      <AskFriendSheet friend={asked} about={name} onClose={() => setAsked(null)} />
    </>
  );
}

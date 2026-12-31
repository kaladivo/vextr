import { useI18n } from "@/i18n";
import type { Chat } from "@/model";
import type { FriendToAsk } from "@/screens/shared/AskFriendSheet";
import { Connections } from "@/screens/shared/Connections";
import { connectionWords } from "./words";

/** How the other person is connected to me, or that nothing about it was proven. */
export function ChatConnections({
  chat: { connections, offer, person },
  onAsk,
}: {
  readonly chat: Pick<Chat, "connections" | "offer" | "person">;
  readonly onAsk: (friend: FriendToAsk) => void;
}) {
  const i18n = useI18n();
  const isFriend = connections.some(({ via }) => via === "friend");
  const isProven = connections.some(({ via }) => via !== "unproven");
  let note: string | null = i18n.t(isProven ? "chats.request.nobodyVouches" : "chats.request.unprovenNote");
  if (isFriend) note = person.known ? null : i18n.t("offerDetail.connection.friendStaysHidden");
  return (
    <Connections
      connections={connections}
      words={(connection) => connectionWords(i18n, offer, connection)}
      note={note}
      onAsk={onAsk}
    />
  );
}

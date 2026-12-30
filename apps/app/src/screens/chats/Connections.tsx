import { useI18n } from "@/i18n";
import type { Chat } from "@/model";
import type { FriendToAsk } from "@/screens/shared/AskFriendSheet";
import { Connections } from "@/screens/shared/Connections";
import { connectionWords } from "./words";

/** How the other person is connected to me, or that nothing about it was proven. */
export function ChatConnections({
  chat: { connections, offer },
  onAsk,
}: {
  readonly chat: Pick<Chat, "connections" | "offer">;
  readonly onAsk: (friend: FriendToAsk) => void;
}) {
  const i18n = useI18n();
  const isProven = connections.some(({ via }) => via !== "unproven");
  return (
    <Connections
      connections={connections}
      words={(connection) => connectionWords(i18n, offer, connection)}
      note={i18n.t(isProven ? "chats.request.nobodyVouches" : "chats.request.unprovenNote")}
      onAsk={onAsk}
    />
  );
}

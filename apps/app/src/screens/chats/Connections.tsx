import { useI18n } from "@/i18n";
import { offerConnectionWords, personWords } from "@/i18n/words";
import { type Chat, type Connection, MAX_CIRCLE_PROOFS } from "@/model";
import type { FriendToAsk } from "@/screens/shared/AskFriendSheet";
import { Connections } from "@/screens/shared/Connections";

/** How the other person is connected to me and whom we have in common, or that nothing about it was proven. */
export function ChatConnections({
  chat: { connections, offer, person },
  limit,
  onAsk,
}: {
  readonly chat: Pick<Chat, "connections" | "offer" | "person">;
  readonly limit?: number;
  readonly onAsk: (friend: FriendToAsk) => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const [closest] = connections;
  const inCommon = connections.filter(({ via }) => via !== "friend" && via !== "unproven");
  const onlyContact = offer.mine && connections.length === 1 && closest?.via === "contact" ? closest.person : null;
  const wordsOf = (connection: Connection) => {
    if (onlyContact) return t("common.connection.throughContact", { name: onlyContact.name });
    return connection.via === "friend" ? personWords(i18n, [connection]) : offerConnectionWords(i18n, connection);
  };
  const noteOf = () => {
    if (closest?.via === "friend") return person.known ? null : t("offerDetail.connection.friendStaysHidden");
    if (closest?.via === "unproven") return t("chats.request.unprovenNote");
    return onlyContact ? t("chats.request.contactNote", { name: onlyContact.name }) : t("chats.request.nobodyVouches");
  };
  const mayBeMore = offer.mine && inCommon.length >= MAX_CIRCLE_PROOFS && t("chats.request.mayBeMore");
  return (
    <Connections
      connections={connections}
      words={wordsOf}
      note={[mayBeMore, noteOf()].filter(Boolean).join(" ") || null}
      onAsk={onAsk}
      {...(limit !== undefined && { limit })}
    />
  );
}

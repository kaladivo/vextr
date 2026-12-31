import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { useI18n } from "@/i18n";
import { firstName } from "@/i18n/words";
import type { Connection, PersonToAsk } from "@/model";
import { type ConnectionLine, ConnectionRows } from "@/ui/OfferFacts";
import { Text } from "@/ui/Text";
import type { FriendToAsk } from "./AskFriendSheet";

const canBeAsked = (person: PersonToAsk): person is FriendToAsk => person.phone !== null;

/** The first friend who can be called about the other person. */
export const friendToAsk = (connections: readonly Connection[]): FriendToAsk | null => {
  for (const connection of connections) {
    if ((connection.via === "contact" || connection.via === "friend of") && canBeAsked(connection.person))
      return connection.person;
  }
  return null;
};

/** How we are connected, one row for each way, and what to think of it. */
export function Connections({
  connections,
  words,
  note,
  onAsk,
  hasPictures = true,
  children,
}: {
  readonly connections: readonly Connection[];
  readonly words: (connection: Connection) => string;
  readonly note: string | null;
  readonly onAsk: (friend: FriendToAsk) => void;
  readonly hasPictures?: boolean;
  /** Between the rows and the note. */
  readonly children?: ReactNode;
}) {
  const { t } = useI18n();
  const toLine = (connection: Connection): ConnectionLine => {
    const key = connection.via + ("circle" in connection ? connection.circle : "");
    const line = { key, text: words(connection) };
    switch (connection.via) {
      case "contact":
      case "friend of": {
        const { person } = connection;
        if (!canBeAsked(person)) return { ...line, name: person.name };
        const askNote = t("offerDetail.connection.askNamed", { name: firstName(person.name) });
        return { ...line, name: person.name, note: askNote, onAsk: () => onAsk(person) };
      }
      case "club":
        return {
          ...line,
          name: connection.name,
          club: connection.circle,
          note: t("offerDetail.connection.clubCaution", { club: connection.name }),
        };
      default:
        return line;
    }
  };
  return (
    <>
      <ConnectionRows connections={connections.map(toLine)} hasPictures={hasPictures} />
      {children}
      {note !== null && (
        <Text variant="meta" colour="ink2" style={styles.note}>
          {note}
        </Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({ note: { paddingTop: 10, paddingHorizontal: 4 } });

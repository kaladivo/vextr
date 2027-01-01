import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { firstName, withoutDoubles } from "@/i18n/words";
import type { Connection, PersonToAsk } from "@/model";
import { type ConnectionLine, ConnectionRows } from "@/ui/OfferFacts";
import { arrow, Row } from "@/ui/Row";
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
  connections: all,
  words,
  note,
  onAsk,
  limit = Number.POSITIVE_INFINITY,
  hasPictures = true,
}: {
  readonly connections: readonly Connection[];
  readonly words: (connection: Connection) => string;
  readonly note: string | null;
  readonly onAsk: (friend: FriendToAsk) => void;
  /** The rest is behind "Show 3 more", unless it is only one. */
  readonly limit?: number;
  readonly hasPictures?: boolean;
}) {
  const { t } = useI18n();
  const [showsAll, setShowsAll] = useState(false);
  const connections = withoutDoubles(all);
  const rest = connections.length - limit;
  const isFolded = !showsAll && rest > 1;
  const shown = isFolded ? connections.slice(0, limit) : connections;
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
      <ConnectionRows connections={shown.map(toLine)} hasPictures={hasPictures} />
      {isFolded && (
        <View style={styles.more}>
          <Row compact onPress={() => setShowsAll(true)} trailing={arrow}>
            <Text strong>{t("offerDetail.connection.showMore", { count: rest })}</Text>
          </Row>
        </View>
      )}
      {note !== null && (
        <Text variant="meta" colour="ink2" style={styles.note}>
          {note}
        </Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({ more: { marginTop: 8 }, note: { paddingTop: 10, paddingHorizontal: 4 } });

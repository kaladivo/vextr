import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { offerConnectionWords, withoutDoubles } from "@/i18n/words";
import type { Connection } from "@/model";
import { AskFriendSheet, type FriendToAsk } from "@/screens/shared/AskFriendSheet";
import { Connections } from "@/screens/shared/Connections";
import { SectionHeading } from "@/ui/Notes";
import { arrow, Row } from "@/ui/Row";
import { Text } from "@/ui/Text";

/** How the offer reached me, whom I can ask about its author, and what to think of it. */
export function OfferConnections({
  connections: all,
  limit,
  hasPictures = true,
}: {
  readonly connections: readonly Connection[];
  /** The rest is behind "Show 3 more", unless it is only one. */
  readonly limit: number;
  readonly hasPictures?: boolean;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const [asked, setAsked] = useState<FriendToAsk | null>(null);
  const [showsAll, setShowsAll] = useState(false);
  const connections = withoutDoubles(all);
  const isFriend = connections.some(({ via }) => via === "friend");
  const rest = connections.length - limit;
  const isFolded = !showsAll && rest > 1;
  return (
    <>
      <SectionHeading>{t("offerDetail.connection.heading")}</SectionHeading>
      <Connections
        connections={isFolded ? connections.slice(0, limit) : connections}
        words={(connection) => offerConnectionWords(i18n, connection)}
        note={t(isFriend ? "offerDetail.connection.friendStaysHidden" : "offerDetail.connection.nobodyVouches")}
        onAsk={setAsked}
        hasPictures={hasPictures}
      >
        {isFolded && (
          <View style={styles.more}>
            <Row compact onPress={() => setShowsAll(true)} trailing={arrow}>
              <Text strong>{t("offerDetail.connection.showMore", { count: rest })}</Text>
            </Row>
          </View>
        )}
      </Connections>
      <AskFriendSheet friend={asked} about={null} onClose={() => setAsked(null)} />
    </>
  );
}

const styles = StyleSheet.create({ more: { marginTop: 8 } });

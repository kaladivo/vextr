import { useState } from "react";
import { useI18n } from "@/i18n";
import { offerConnectionWords } from "@/i18n/words";
import type { Connection } from "@/model";
import { AskFriendSheet, type FriendToAsk } from "@/screens/shared/AskFriendSheet";
import { Connections } from "@/screens/shared/Connections";
import { SectionHeading } from "@/ui/Notes";

/** How the offer reached me, whom I can ask about its author, and what to think of it. */
export function OfferConnections({
  connections,
  limit,
  hasPictures = true,
}: {
  readonly connections: readonly Connection[];
  readonly limit: number;
  readonly hasPictures?: boolean;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const [asked, setAsked] = useState<FriendToAsk | null>(null);
  const isFriend = connections.some(({ via }) => via === "friend");
  return (
    <>
      <SectionHeading>{t("offerDetail.connection.heading")}</SectionHeading>
      <Connections
        connections={connections}
        words={(connection) => offerConnectionWords(i18n, connection)}
        note={t(isFriend ? "offerDetail.connection.friendStaysHidden" : "offerDetail.connection.nobodyVouches")}
        onAsk={setAsked}
        limit={limit}
        hasPictures={hasPictures}
      />
      <AskFriendSheet friend={asked} about={null} onClose={() => setAsked(null)} />
    </>
  );
}

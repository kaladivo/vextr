import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import type { MyOfferCard, Publishing } from "@/model";
import { Icon } from "@/ui/Icon";
import { ProgressBar, TodoDot } from "@/ui/Notes";
import { arrow, Row, RowText } from "@/ui/Row";
import { useRoom } from "@/ui/theme";

const SENT_SECONDS = 3;

const secondsLeft = (publishing: Publishing) =>
  publishing.state === "sent" ? publishing.at + SENT_SECONDS - Date.now() / 1000 : 0;

/** "Sent" is news only for a moment. */
const useIsJustSent = (publishing: Publishing) => {
  const [over, setOver] = useState<Publishing | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setOver(publishing), Math.max(0, secondsLeft(publishing)) * 1000);
    return () => clearTimeout(timer);
  }, [publishing]);
  return over !== publishing && secondsLeft(publishing) > 0;
};

/** Joined under the card: how far it got, or who asked. Null when there is nothing to say. */
export const useOfferStatus = ({ publishing, newRequests, status }: MyOfferCard) => {
  const isJustSent = useIsJustSent(publishing);
  if (status === "ended") return null;
  if (publishing.state !== "sent" || isJustSent) return publishing;
  return newRequests > 0 ? ({ state: "requests", count: newRequests } as const) : null;
};

type Status = NonNullable<ReturnType<typeof useOfferStatus>>;

export function StatusRow({
  status,
  selected,
  servers,
  onOpen,
}: {
  readonly status: Status;
  readonly selected?: boolean;
  /** Shows which servers are silent. */
  readonly servers?: boolean;
  readonly onOpen?: (() => void) | undefined;
}) {
  const { t } = useI18n();
  const { isWide } = useRoom();
  const row = { selected, onPress: onOpen, compact: true } as const;
  switch (status.state) {
    case "sending": {
      const percent = Math.floor((status.sent / Math.max(1, status.total)) * 100);
      const words = t("newOffer.publish.status.sending", { percent });
      return (
        <Row {...row} aria-label={words}>
          <View style={styles.sending}>
            <RowText title={words} large={false} selected={selected} />
            <ProgressBar part={status.sent} all={status.total} />
          </View>
        </Row>
      );
    }
    case "some servers silent": {
      const words = t("newOffer.publish.status.partialFailure");
      const retrying = status.isRetrying && t("newOffer.publish.status.retrying");
      const note = [retrying, servers && status.servers.join(", ")].filter(Boolean).join(": ") || undefined;
      return (
        <Row
          {...row}
          aria-label={[words, note].filter(Boolean).join(", ")}
          leading={<Icon name="alert" size={18} colour="warn" />}
        >
          <RowText title={words} note={note} large={false} selected={selected} />
        </Row>
      );
    }
    case "nobody yet": {
      const words = t("newOffer.publish.status.nobodyYet");
      const note = t("newOffer.publish.status.nobodyYetNote");
      return (
        <Row
          {...row}
          aria-label={`${words}. ${note}`}
          leading={<Icon name="people" size={18} colour="warn" />}
          trailing={isWide ? undefined : arrow}
        >
          <RowText title={words} note={note} large={false} selected={selected} />
        </Row>
      );
    }
    case "waiting for connection": {
      const words = t("newOffer.publish.status.waitingConnection");
      return (
        <Row {...row} aria-label={words} leading={<Icon name="time" size={18} colour="ink2" />}>
          <RowText title={words} large={false} selected={selected} />
        </Row>
      );
    }
    case "photos missing": {
      const words = t("newOffer.publish.status.photosMissing");
      const note = t("newOffer.publish.status.photosMissingNote");
      return (
        <Row {...row} aria-label={`${words}. ${note}`} leading={<Icon name="time" size={18} colour="ink2" />}>
          <RowText title={words} note={note} large={false} selected={selected} />
        </Row>
      );
    }
    case "sent": {
      const words = t("newOffer.publish.status.sent");
      return (
        <Row {...row} aria-label={words} leading={<Icon name="check" size={18} colour="ok" />}>
          <RowText title={words} large={false} selected={selected} />
        </Row>
      );
    }
    case "requests": {
      const words = t("newOffer.myOffer.requestsCount", { count: status.count });
      return (
        <Row {...row} aria-label={words} leading={<TodoDot />} trailing={isWide ? undefined : arrow}>
          <RowText title={words} large={false} selected={selected} />
        </Row>
      );
    }
  }
}

const styles = StyleSheet.create({ sending: { gap: 6, paddingVertical: 4 } });

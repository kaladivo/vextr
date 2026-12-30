import { StyleSheet, View } from "react-native";
import { keepTogether, useI18n } from "@/i18n";
import { priceWords, sideWord } from "@/i18n/words";
import type { ChatOffer } from "@/model";
import { useCorners } from "@/ui/Joined";
import { SideTag } from "@/ui/SideTag";
import { Text } from "@/ui/Text";
import { useTextScale } from "@/ui/theme";
import { Touch } from "@/ui/Touch";
import { placeLine } from "./words";

/** What the chat is about, in short. Opens the offer. */
export function OfferTile({
  offer,
  onPress,
  narrow = false,
}: {
  readonly offer: ChatOffer;
  readonly onPress: () => void;
  /** Beside the messages. The price has the whole line then. */
  readonly narrow?: boolean;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const corners = useCorners();
  const textScale = useTextScale();
  const label = t(offer.mine ? "newOffer.myOffer.title" : "offerDetail.title");
  const side = sideWord(i18n, offer);
  const price = priceWords(i18n, offer.price);
  const place = placeLine(i18n, offer);
  const tag = <SideTag side={offer.side} type={offer.type} label={side} />;
  const caption = (
    <Text variant="meta" colour="ink2">
      {label}
    </Text>
  );
  return (
    <Touch
      role="link"
      onPress={onPress}
      aria-label={[label, side, price, offer.title, place].filter(Boolean).join(", ")}
      background="tile"
      style={[styles.tile, corners]}
    >
      {narrow && (
        <View style={styles.head}>
          {caption}
          {tag}
        </View>
      )}
      <View style={styles.line}>
        <View style={[styles.words, { flexBasis: 150 * textScale }]}>
          {!narrow && caption}
          <Text variant={narrow ? "trade" : "price"}>{price}</Text>
          {offer.title !== "" && <Text strong>{keepTogether(offer.title)}</Text>}
          {place !== "" && (
            <Text variant="meta" colour="ink2">
              {place}
            </Text>
          )}
        </View>
        {!narrow && tag}
      </View>
    </Touch>
  );
}

const styles = StyleSheet.create({
  tile: { paddingTop: 10, paddingBottom: 12, paddingHorizontal: 14 },
  head: { minHeight: 28, flexDirection: "row", alignItems: "center", gap: 8 },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  words: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
});

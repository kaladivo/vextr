import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useI18n } from "@/i18n";
import type { OfferCard } from "@/model";
import { ModelOfferCard } from "@/screens/shared/ModelOfferCard";
import { SectionHeading } from "@/ui/Notes";
import { OfferCardPlaceholder } from "@/ui/OfferCard";
import { Text } from "@/ui/Text";
import { radius, useColours } from "@/ui/theme";

/** The card as others will see it, under the form of a phone. */
export function Preview({ offer }: { readonly offer: OfferCard }) {
  const { t } = useI18n();
  return (
    <View>
      <SectionHeading>{t("newOffer.preview")}</SectionHeading>
      <ModelOfferCard offer={{ ...offer, mine: false }} />
      <Text variant="meta" colour="ink2" style={styles.note}>
        {t("newOffer.previewNote")}
      </Text>
    </View>
  );
}

/** The same beside the form, always in view. */
export function PreviewPanel({
  offer,
  style,
}: {
  readonly offer: OfferCard | null;
  readonly style: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const colours = useColours();
  return (
    <View role="complementary" style={[styles.panel, { backgroundColor: colours.art }, style]}>
      <Text variant="meta" strong>
        {t("newOffer.preview")}
      </Text>
      <View style={styles.middle}>
        {offer ? <ModelOfferCard offer={{ ...offer, mine: false }} background="page" /> : <OfferCardPlaceholder />}
      </View>
      <Text variant="meta">{t("newOffer.previewNote")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { paddingTop: 10, paddingHorizontal: 4 },
  panel: { width: "45%", maxWidth: 440, marginVertical: 24, marginRight: 16, borderRadius: radius.art, padding: 20 },
  middle: { flex: 1, justifyContent: "center" },
});

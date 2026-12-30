import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type MarketRow, model, type OfferCard } from "@/model";
import { ModelOfferCard } from "@/screens/shared/ModelOfferCard";
import { CollapsedCircle } from "@/ui/OfferCard";
import { lookOf } from "@/ui/people/look";
import { space } from "@/ui/theme";
import { hideOffer } from "./hiddenNotice";
import { SwipeRow } from "./SwipeRow";

/** Between two cards. */
export const MarketGap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({ gap: { height: space.gap } });

type OfferRowProps = {
  readonly offer: OfferCard;
  readonly href: string;
  readonly selected?: boolean;
  readonly onOpen: (offer: OfferCard) => void;
};

/** An offer in a list. Swiping saves or hides it, a screen reader has both as actions. */
export const OfferRow = memo(function OfferRow({ offer, href, selected = false, onOpen }: OfferRowProps) {
  const { t } = useI18n();
  const { id, saved, mine } = offer;
  const save = () => model.market.save(id, !saved);
  const hide = () => hideOffer(id);
  const saveLabel = t(saved ? "market.card.swipeUnsave" : "market.card.swipeSave");
  const hideLabel = t("market.card.swipeHide");
  if (mine) return <ModelOfferCard offer={offer} href={href} selected={selected} onPress={() => onOpen(offer)} />;
  return (
    <SwipeRow
      id={id}
      right={{ icon: "star", label: saveLabel, onSwipe: save }}
      left={{ icon: "hidden", label: hideLabel, onSwipe: hide }}
    >
      <ModelOfferCard
        offer={offer}
        href={href}
        selected={selected}
        onPress={() => onOpen(offer)}
        accessibilityActions={[
          { name: "save", label: saveLabel },
          { name: "hide", label: hideLabel },
        ]}
        onAccessibilityAction={({ nativeEvent }) => (nativeEvent.actionName === "save" ? save() : hide())}
      />
    </SwipeRow>
  );
});

type Crowd = Extract<MarketRow, { type: "crowd" }>;

export const CrowdRow = memo(function CrowdRow({
  crowd: { person, count, isCapped, avatars },
  onOpen,
}: {
  readonly crowd: Crowd;
  readonly onOpen: (personId: string) => void;
}) {
  const { t } = useI18n();
  const words = { count, name: person.name };
  return (
    <CollapsedCircle
      looks={avatars.map(lookOf)}
      label={t(isCapped ? "market.popularCircle.collapsedRowCapped" : "market.popularCircle.collapsedRow", words)}
      href={`/crowd/${encodeURIComponent(person.id)}`}
      onPress={() => onOpen(person.id)}
    />
  );
});

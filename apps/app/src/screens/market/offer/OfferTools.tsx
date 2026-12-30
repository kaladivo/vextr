import { useState } from "react";
import { View } from "react-native";
import { useI18n } from "@/i18n";
import { model, type OfferDetail } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { IconButton } from "@/ui/IconButton";
import { type Anchor, Menu, type MenuItem, useAnchor } from "@/ui/Menu";
import { hideOffer } from "../hiddenNotice";
import { type Circle, circleOf, HideCircleSheet } from "./HideCircleSheet";

/** Star and more. On a picture they need a background. */
export function OfferTools({
  offer: { id, saved, mine, connections },
  onPicture = false,
}: {
  readonly offer: OfferDetail;
  readonly onPicture?: boolean;
}) {
  const { t } = useI18n();
  const goBack = useGoBack("/market");
  const { ref, measure } = useAnchor();
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [circle, setCircle] = useState<Circle | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  if (mine) return null;

  const circles = connections.map((connection) => circleOf(connection, t)).filter((item) => item !== null);
  const hideLabel = t("offerDetail.actions.hideCircle");
  const items: readonly MenuItem[] = [
    {
      icon: "star",
      label: t(saved ? "offerDetail.actions.unsave" : "offerDetail.actions.save"),
      onPress: () => model.market.save(id, !saved),
    },
    {
      icon: "hidden",
      label: t("offerDetail.actions.hideOffer"),
      onPress: () => {
        hideOffer(id);
        goBack();
      },
    },
    ...circles.map((item) => ({
      icon: "people" as const,
      label: circles.length > 1 ? `${hideLabel}: ${item.name}` : hideLabel,
      onPress: () => {
        setCircle(item);
        setIsAsking(true);
      },
    })),
  ];
  const background = onPicture ? "page" : undefined;
  return (
    <>
      <IconButton
        icon="star"
        label={t(saved ? "common.a11y.unsaveOffer" : "common.a11y.saveOffer")}
        {...(saved ? { background: "soft" } : background && { background })}
        onPress={() => model.market.save(id, !saved)}
      />
      <View ref={ref} collapsable={false}>
        <IconButton
          icon="more"
          label={t("common.a11y.moreOptions")}
          {...(background && { background })}
          aria-expanded={isOpen}
          onPress={() => {
            measure(setAnchor);
            setIsOpen(true);
          }}
        />
      </View>
      <Menu
        title={t("common.a11y.moreOptions")}
        items={items}
        anchor={anchor}
        open={isOpen}
        onClose={() => setIsOpen(false)}
      />
      {circle && (
        <HideCircleSheet circle={circle} open={isAsking} onClose={() => setIsAsking(false)} onHidden={goBack} />
      )}
    </>
  );
}

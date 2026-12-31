import { useState } from "react";
import { View } from "react-native";
import { useI18n } from "@/i18n";
import { model, type OfferDetail, useChat } from "@/model";
import { useFriendToo } from "@/screens/shared/BlockSheet";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { reportedOffer, ReportSheet } from "@/screens/shared/ReportSheet";
import { useGoBack } from "@/shell/navigation";
import { IconButton } from "@/ui/IconButton";
import { type Anchor, Menu, type MenuItem, useAnchor } from "@/ui/Menu";
import { hideOffer } from "../hiddenNotice";
import { type Circle, circleOf, HideCircleSheet } from "./HideCircleSheet";

/** Star and more. On a picture they need a background. */
export function OfferTools({
  offer,
  onPicture = false,
}: {
  readonly offer: OfferDetail;
  readonly onPicture?: boolean;
}) {
  const { id, saved, mine, connections, chatId, footer, photos } = offer;
  const i18n = useI18n();
  const { t } = i18n;
  const goBack = useGoBack("/market");
  const chat = useChat(chatId ?? "");
  const friendToo = useFriendToo(chat.state === "ready" ? chat.chat : null);
  const { ref, measure } = useAnchor();
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [circle, setCircle] = useState<Circle | null>(null);
  const [asking, setAsking] = useState<"circle" | "report" | "block" | null>(null);
  if (mine) return null;

  const circles = connections.map((connection) => circleOf(connection, t)).filter((item) => item !== null);
  const hideLabel = t("offerDetail.actions.hideCircle");
  const isHidden = footer.state === "hidden";
  const stopAsking = () => setAsking(null);
  const items: readonly (MenuItem | false)[] = [
    {
      icon: "star",
      label: t(saved ? "offerDetail.actions.unsave" : "offerDetail.actions.save"),
      onPress: () => model.market.save(id, !saved),
    },
    !isHidden && {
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
        setAsking("circle");
      },
    })),
    { icon: "alert", label: t("offerDetail.actions.reportOffer"), danger: true, onPress: () => setAsking("report") },
    !isHidden && {
      icon: "close",
      label: t("offerDetail.actions.blockAuthor"),
      danger: true,
      onPress: () => setAsking("block"),
    },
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
        items={items.filter((item) => item !== false)}
        anchor={anchor}
        open={isOpen}
        onClose={() => setIsOpen(false)}
      />
      {circle && (
        <HideCircleSheet circle={circle} open={asking === "circle"} onClose={stopAsking} onHidden={goBack} />
      )}
      <ReportSheet
        open={asking === "report"}
        onClose={stopAsking}
        title={t("report.titleOffer")}
        offerId={id}
        reported={reportedOffer(i18n, offer, photos)}
        onReport={(reason) => model.market.report(id, reason)}
        onUndo={() => model.market.hide(id, false)}
        onDone={goBack}
      />
      <ConfirmSheet
        open={asking === "block"}
        onClose={stopAsking}
        title={t("offerDetail.actions.blockAuthorConfirm.title")}
        body={[t("offerDetail.actions.blockAuthorConfirm.body"), friendToo].filter(Boolean).join(" ")}
        confirm={t("chats.chat.blockConfirm.confirm")}
        danger
        onConfirm={() => {
          if (chatId) model.chats.block(chatId);
          else model.market.block(id);
          goBack();
        }}
      />
    </>
  );
}

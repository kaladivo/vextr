import { type I18n, useI18n } from "@/i18n";
import { offerConnectionWords, offerPaymentWords, placeWords, premiumWords, priceWords, sideWord } from "@/i18n/words";
import type { OfferCard as Offer } from "@/model";
import { lookOf } from "@/ui/people/look";
import { OfferCard, type OfferCardProps } from "@/ui/OfferCard";
import { usePhotoSource } from "./usePhotoSource";

const markOf = ({ t }: I18n, { status, chatId, saved }: Offer): OfferCardProps["mark"] => {
  if (status === "ended") return { icon: "time", label: t("market.card.ended") };
  if (status === "paused") return { icon: "time", label: t("market.card.paused") };
  if (chatId !== null) return { icon: "chats", label: t("market.card.alreadyTalking") };
  if (saved) return { icon: "star", label: t("market.card.saved") };
  return undefined;
};

/** The words of an offer. The page of an offer uses them, too. */
export const offerWords = (i18n: I18n, offer: Offer) => {
  const { t, format } = i18n;
  const [closest, ...others] = offer.connections;
  return {
    look: lookOf(offer.avatar),
    connection: closest ? offerConnectionWords(i18n, closest) : "",
    more: others.length > 0 ? t("common.connection.more", { count: others.length }) : undefined,
    side: offer.side,
    type: offer.type,
    sideLabel: sideWord(i18n, offer),
    price: priceWords(i18n, offer.price),
    rate: offer.price.type === "bitcoin" ? premiumWords(i18n, offer.price.premium) : undefined,
    title: offer.title,
    text: offer.text,
    place: [placeWords(i18n, offer), offerPaymentWords(i18n, offer)].filter(Boolean).join(" · "),
    age: format.age(offer.age),
  };
};

type ModelOfferCardProps = Pick<
  OfferCardProps,
  "accessibilityActions" | "href" | "onAccessibilityAction" | "onLongPress" | "onPress" | "selected" | "testID"
> & {
  readonly offer: Offer;
  /** Instead of the connection, for example who can see my own offer. */
  readonly who?: string;
  readonly mark?: OfferCardProps["mark"];
  readonly background?: OfferCardProps["background"];
};

/** An offer of the model as a card. Lists use this, so that every list says the same. */
export function ModelOfferCard({ offer, who, ...rest }: ModelOfferCardProps) {
  const i18n = useI18n();
  const photo = usePhotoSource(offer.photo);
  const words = offerWords(i18n, offer);
  const mine = offer.mine ? i18n.t("market.card.yours") : words.connection;
  return (
    <OfferCard
      mark={markOf(i18n, offer)}
      quiet={offer.status !== "active"}
      {...words}
      connection={who ?? mine}
      photo={photo}
      {...rest}
    />
  );
}

import { StyleSheet } from "react-native";
import { useI18n } from "@/i18n";
import { type HiddenCircle, type HiddenOffer, model, useHiddenCircles, useHiddenOffers } from "@/model";
import { offerWords } from "@/screens/shared/ModelOfferCard";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Icon } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { Intro, SectionHeading } from "@/ui/Notes";
import { HiddenAvatar } from "@/ui/people/HiddenPerson";
import { ClubPicture, Initials } from "@/ui/Photo";
import { Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { circleOf } from "./offer/HideCircleSheet";

export function HiddenScreen() {
  const { t } = useI18n();
  const goBack = useGoBack("/filters");
  const circles = useHiddenCircles();
  const offers = useHiddenOffers();
  return (
    <Screen header={<BackHeader title={t("market.hidden.title")} onBack={goBack} />}>
      {circles.length + offers.length === 0 && <Intro title={t("market.hidden.empty")} />}
      {circles.length > 0 && (
        <>
          <SectionHeading>{t("market.hidden.circlesHeading")}</SectionHeading>
          <Text colour="ink2" style={styles.body}>
            {t("market.hidden.circlesBody")}
          </Text>
          <Joined>
            {circles.map((hidden) => (
              <Circle key={"circle" in hidden.connection ? hidden.connection.circle : ""} hidden={hidden} />
            ))}
          </Joined>
        </>
      )}
      {offers.length > 0 && (
        <>
          <SectionHeading>{t("market.hidden.offersHeading")}</SectionHeading>
          <Joined>
            {offers.map((hidden) => (
              <Offer key={hidden.offer.id} hidden={hidden} />
            ))}
          </Joined>
        </>
      )}
    </Screen>
  );
}

function Circle({ hidden: { connection, offers } }: { readonly hidden: HiddenCircle }) {
  const { t } = useI18n();
  const circle = circleOf(connection, t);
  if (!circle) return null;
  const hasName = connection.via === "contact" || connection.via === "friend of";
  return (
    <Row
      leading={
        connection.via === "club" ? (
          <ClubPicture name={connection.name} seed={connection.circle} />
        ) : hasName ? (
          <Initials name={circle.name} size={40} />
        ) : (
          <Icon name="people" size={24} colour="ink2" />
        )
      }
      trailing={<ShowAgain name={circle.name} onPress={() => model.market.hideCircle(circle.id, false)} />}
    >
      <RowText title={capital(circle.name)} note={t("market.resultCount", { count: offers })} />
    </Row>
  );
}

function Offer({ hidden: { offer, reported } }: { readonly hidden: HiddenOffer }) {
  const i18n = useI18n();
  const { look, title, sideLabel, price } = offerWords(i18n, offer);
  const name = `${title || sideLabel} · ${price}`;
  return (
    <Row
      leading={<HiddenAvatar look={look} size={40} />}
      trailing={<ShowAgain name={name} onPress={() => model.market.hide(offer.id, false)} />}
    >
      <RowText title={name} note={i18n.t(reported ? "market.hidden.youReported" : "market.hidden.youHid")} />
    </Row>
  );
}

function ShowAgain({ name, onPress }: { readonly name: string; readonly onPress: () => void }) {
  const label = useI18n().t("market.hidden.showAgain");
  return <Button kind="raised" small label={label} spokenLabel={`${label}, ${name}`} onPress={onPress} />;
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 4, paddingBottom: 10 },
});

/** "your number" also stands in the middle of a sentence. */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type HiddenCircle, model, useHiddenCircles } from "@/model";
import { ModelClubPicture } from "@/screens/shared/ModelClubPicture";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Icon } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { Intro } from "@/ui/Notes";
import { Initials } from "@/ui/Photo";
import { Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { circleOf } from "./offer/HideCircleSheet";

export function HiddenCirclesScreen() {
  const { t } = useI18n();
  const goBack = useGoBack("/filters");
  const circles = useHiddenCircles();
  return (
    <Screen header={<BackHeader title={t("market.hiddenCircles.title")} onBack={goBack} />}>
      {circles.length === 0 && <Intro title={t("market.hiddenCircles.empty")} />}
      <Text variant="large" colour="ink2" style={styles.body}>
        {t("market.hiddenCircles.body")}
      </Text>
      <Joined>
        {circles.map((hidden) => (
          <Circle key={"circle" in hidden.connection ? hidden.connection.circle : ""} hidden={hidden} />
        ))}
      </Joined>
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
          <ModelClubPicture name={connection.name} picture={connection.picture} />
        ) : hasName ? (
          <Initials name={circle.name} size={40} />
        ) : (
          <Icon name="people" size={24} colour="ink2" />
        )
      }
      trailing={
        <Button
          kind="raised"
          small
          label={t("market.hiddenCircles.show")}
          spokenLabel={`${t("market.hiddenCircles.show")}, ${circle.name}`}
          onPress={() => model.market.hideCircle(circle.id, false)}
        />
      }
    >
      <View>
        <RowText title={capital(circle.name)} />
        <Text variant="meta" colour="ink2">
          {t("market.resultCount", { count: offers })}
        </Text>
      </View>
    </Row>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 4, paddingBottom: 16 },
});

/** "your number" also stands in the middle of a sentence. */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

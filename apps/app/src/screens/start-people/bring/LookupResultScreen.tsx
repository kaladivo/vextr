import { Redirect, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { useLookup } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { cast } from "@/ui/art/cast";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { Intro } from "@/ui/Notes";
import { AvatarStack, HiddenAvatar } from "@/ui/people/HiddenPerson";
import { Initials } from "@/ui/Photo";
import { Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { useColours } from "@/ui/theme";
import { InviteButton } from "../parts/InviteButton";

const NARROW = 512;
const strangers = [cast.mossCrop, cast.stoneCurls, cast.earFlaps];

/** Two facts. Nobody can count how many people that reaches, so there is no such number. */
export function LookupResultScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const colours = useColours();
  const goBack = useGoBack("/bring");
  const lookup = useLookup();
  if (lookup.state !== "finished") return <Redirect href="/bring" />;

  const { onVextr, connecting } = lookup;
  const isAnybodyHere = onVextr.length > 0;
  const openMarket = () => router.dismissTo("/market");
  return (
    <Screen
      maxWidth={NARROW}
      header={<BackHeader onBack={goBack} />}
      footer={
        isAnybodyHere ? (
          <>
            <Button label={t("bringPeople.result.openMarket")} onPress={openMarket} />
            <InviteButton kind="text" label={t("bringPeople.result.inviteFriends")} />
          </>
        ) : (
          <>
            <InviteButton kind="main" label={t("bringPeople.result.inviteFriends")} />
            <Button kind="text" label={t("bringPeople.result.openMarket")} onPress={openMarket} />
          </>
        )
      }
    >
      <Crowd picture={isAnybodyHere ? "five" : "alone"} />
      <View style={styles.intro}>
        <Intro title={t("bringPeople.result.title")}>
          {isAnybodyHere ? undefined : t("bringPeople.result.noneOnVextr")}
        </Intro>
      </View>
      <Joined>
        {isAnybodyHere && (
          <Row
            leading={
              <AvatarStack round background={colours.tile}>
                {onVextr.slice(0, 3).map(({ id, name }) => (
                  <Initials key={id} name={name} size={34} />
                ))}
              </AvatarStack>
            }
          >
            <RowText
              title={t("bringPeople.result.foundOnVextr", { count: onVextr.length })}
              note={t("bringPeople.result.friendsNote")}
            />
          </Row>
        )}
        {connecting > 0 && (
          <Row
            leading={
              <AvatarStack background={colours.tile}>
                {strangers.map((look, index) => (
                  <HiddenAvatar key={index} look={look} size={34} />
                ))}
              </AvatarStack>
            }
          >
            <RowText title={t("bringPeople.result.connectingNumbers", { count: connecting })} />
          </Row>
        )}
      </Joined>
    </Screen>
  );
}

const styles = StyleSheet.create({ intro: { paddingTop: 18 } });

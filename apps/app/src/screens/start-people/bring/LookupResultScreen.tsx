import { Redirect, useRouter } from "expo-router";
import type { ReactNode } from "react";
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
import { ContactPicture } from "../parts/ContactPicture";
import { Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { useColours, useRoom } from "@/ui/theme";

const NARROW = 512;
const MAX_FACES = 3;
const strangers = [cast.mossCrop, cast.stoneCurls, cast.earFlaps];

/** Two facts. Nobody can count how many people that reaches, so there is no such number. */
export function LookupResultScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const colours = useColours();
  const { isWide } = useRoom();
  const goBack = useGoBack("/bring");
  const lookup = useLookup();
  if (lookup.state !== "finished") return <Redirect href="/bring" />;

  const { onVextr, connecting } = lookup;
  const isAnybodyHere = onVextr.length > 0;
  const openMarket = () => router.dismissTo("/market");
  const secondKind = isWide ? "quiet" : "text";
  const buttons = [
    <Button
      key="market"
      grow={isWide}
      kind={isAnybodyHere ? "main" : secondKind}
      label={t("bringPeople.result.openMarket")}
      onPress={openMarket}
    />,
    <Button
      key="invite"
      grow={isWide}
      kind={isAnybodyHere ? secondKind : "main"}
      label={t("bringPeople.result.inviteFriends")}
      onPress={() => router.push("/bring/qr")}
    />,
  ];
  // The main one is first on a phone and last in a row.
  if (isAnybodyHere === isWide) buttons.reverse();
  return (
    <Screen
      maxWidth={NARROW}
      header={<BackHeader onBack={goBack} />}
      footer={isWide ? <View style={styles.row}>{buttons}</View> : buttons}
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
              <Faces>
                <AvatarStack round background={colours.tile}>
                  {onVextr.slice(0, MAX_FACES).map(({ id, name }) => (
                    <ContactPicture key={id} id={id} name={name} size={34} />
                  ))}
                </AvatarStack>
              </Faces>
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
              <Faces>
                <AvatarStack background={colours.tile}>
                  {strangers.map((look, index) => (
                    <HiddenAvatar key={index} look={look} size={34} />
                  ))}
                </AvatarStack>
              </Faces>
            }
          >
            <RowText title={t("bringPeople.result.connectingNumbers", { count: connecting })} />
          </Row>
        )}
      </Joined>
    </Screen>
  );
}

/** As wide for one face as for three, so that the texts of both rows start at one line. */
const Faces = ({ children }: { readonly children: ReactNode }) => <View style={styles.faces}>{children}</View>;

const styles = StyleSheet.create({
  intro: { paddingTop: 18 },
  faces: { minWidth: 54 },
  row: { flexDirection: "row", gap: 8 },
});

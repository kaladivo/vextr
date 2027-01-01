import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { type I18n, useI18n } from "@/i18n";
import { type AudienceChoice, type AudienceFacts, hasReceivers, useAudience } from "@/model";
import { Button } from "@/ui/Button";
import { Icon } from "@/ui/Icon";
import { Joined } from "@/ui/Joined";
import { ErrorLine, InfoRow, SectionHeading } from "@/ui/Notes";
import { ClubPicture } from "@/ui/Photo";
import { CheckboxRow, ChoiceCard } from "@/ui/Row";
import { Text } from "@/ui/Text";
import { Touch } from "@/ui/Touch";
import type { StepProps } from "./step";

export function AudienceStep({ draft: { audience }, change, problems }: StepProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const router = useRouter();
  const facts = useAudience();
  const { friends, clubs, hasFewFriends, hasOneOperator, leftOut } = facts;
  const hasNobody = !hasReceivers(audience, facts);
  const set = (changes: Partial<AudienceChoice>) => change({ audience: { ...audience, ...changes } });
  /** With a club, the offer does not need friends, so a second tap takes the choice back. */
  const choose = (to: "friends" | "friends of friends") => set({ to: audience.to === to ? null : to });
  const isWide = audience.to === "friends of friends";
  return (
    <>
      <View role="radiogroup" aria-label={t("newOffer.audience.question")} style={styles.choices}>
        <ChoiceCard
          title={t("newOffer.audience.friends.label")}
          note={
            friends > 0
              ? `${t("newOffer.audience.friends.count", { count: friends })}. ${t("newOffer.audience.friends.body")}`
              : t("newOffer.audience.nobody")
          }
          chosen={audience.to === "friends"}
          onChoose={() => choose("friends")}
        />
        <ChoiceCard
          title={t("newOffer.audience.friendsOfFriends.label")}
          note={reachOf(i18n, facts)}
          chosen={isWide}
          onChoose={() => choose("friends of friends")}
        />
      </View>
      {problems.length > 0 && <ErrorLine>{t("newOffer.audience.selectAudienceError")}</ErrorLine>}
      {hasNobody && audience.to !== null && (
        <View style={styles.nobody}>
          <InfoRow icon="alert" colour="warn">
            {t("newOffer.audience.nobodyWarning")}
          </InfoRow>
          <Button kind="quiet" small label={t("people.addFriend")} onPress={() => router.push("/bring/qr")} />
        </View>
      )}
      {!hasNobody && hasFewFriends && audience.to !== null && (
        <InfoRow icon="alert" colour="warn">
          {t("newOffer.audience.fewFriendsWarning")}
        </InfoRow>
      )}
      {isWide && hasOneOperator && <OneOperator />}
      {clubs.length > 0 && (
        <>
          <SectionHeading>{t("newOffer.audience.clubsHeading")}</SectionHeading>
          <Joined>
            {clubs.map(({ circle, name }) => (
              <CheckboxRow
                key={circle}
                title={name}
                leading={<ClubPicture name={name} seed={circle} />}
                on={audience.clubs.includes(circle)}
                onChange={(on) =>
                  set({ clubs: on ? [...audience.clubs, circle] : audience.clubs.filter((other) => other !== circle) })
                }
              />
            ))}
          </Joined>
        </>
      )}
      {leftOut.length > 0 && (
        <LeftOut people={leftOut} isOnlyForFriends={audience.to === "friends" && audience.clubs.length === 0} />
      )}
    </>
  );
}

const reachOf = ({ t }: I18n, { friends, contacts, reach }: AudienceFacts) => {
  if (reach !== null)
    return t(`newOffer.audience.friendsOfFriends.${contacts > 0 ? "reachCountedWithContacts" : "reachCounted"}`, { count: reach });
  if (friends === 0)
    return t(contacts > 0 ? "newOffer.audience.friendsOfFriends.reachContactsOnly" : "newOffer.audience.nobody");
  return contacts > 0
    ? t("newOffer.audience.friendsOfFriends.reachWithFriends", { count: friends })
    : t("newOffer.audience.friendsOfFriends.reachFriendsOnly", { count: friends });
};

/** One operator runs the verifier and all directories, so it could read these offers. */
function OneOperator() {
  const { t } = useI18n();
  const router = useRouter();
  const link = t("newOffer.audience.directoryDetailsLink");
  return (
    <View style={styles.operator}>
      <Text variant="meta" colour="ink2">
        {t("newOffer.audience.directoryLine")}
      </Text>
      <Touch role="link" aria-label={link} onPress={() => router.push("/account/network/operator")} style={styles.link}>
        <Text strong>{link}</Text>
        <Icon name="next" size={16} />
      </Touch>
    </View>
  );
}

function LeftOut({
  people,
  isOnlyForFriends,
}: {
  readonly people: AudienceFacts["leftOut"];
  /** Then there is no other way to them. */
  readonly isOnlyForFriends: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const heading = t("newOffer.audience.excludedHeading");
  const edit = t("newOffer.audience.editExcluded");
  return (
    <View style={styles.leftOut}>
      <View style={styles.names}>
        <Text strong>{heading}</Text>
        <Text variant="meta" colour="ink2">
          {people.map(({ name }) => name).join(", ")}
        </Text>
        <Text variant="meta" colour="ink2">
          {t(isOnlyForFriends ? "newOffer.audience.excludedFromFriends" : "newOffer.audience.excludedNote")}
        </Text>
      </View>
      <Button
        kind="quiet"
        small
        label={edit}
        spokenLabel={`${edit}, ${heading}`}
        onPress={() => router.push("/left-out")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { gap: 8 },
  operator: { paddingTop: 10, paddingHorizontal: 4 },
  link: { minHeight: 44, flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6 },
  leftOut: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12, paddingLeft: 4 },
  names: { flex: 1, minWidth: 0, gap: 4 },
  nobody: { alignItems: "flex-start", gap: 12 },
});

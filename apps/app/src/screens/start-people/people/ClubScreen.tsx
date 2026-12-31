import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Club, model, noFilters, useClub, useFilters } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { ClubArt } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { InfoRow } from "@/ui/Notes";
import { ClubPicture } from "@/ui/Photo";
import { QrCode } from "@/ui/QrCode";
import { Screen } from "@/ui/Screen";
import { Sheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { Columns, TWO_COLUMNS } from "../parts/Columns";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { DetailHead } from "../parts/DetailHead";
import { NotReady } from "../parts/NotReady";
import { useShare } from "../parts/share";

function Head({ club: { id, name } }: { readonly club: Club }) {
  const { isWide } = useRoom();
  if (isWide) return <DetailHead picture={<ClubPicture name={name} seed={id} size={94} />} name={name} />;
  return (
    <View style={styles.head}>
      <ClubArt name={name} seed={id} />
      <Text variant="heading" centred>
        {name}
      </Text>
    </View>
  );
}

function Offers({ club: { id } }: { readonly club: Club }) {
  const { t } = useI18n();
  const router = useRouter();
  const { currency } = useFilters().price;
  const see = () => {
    model.market.setFilters({ ...noFilters(currency), club: id });
    router.dismissTo("/market");
  };
  const post = () => {
    model.drafts.change("new", { audience: { to: null, clubs: [id] } });
    router.push("/new-offer");
  };
  return (
    <View style={styles.buttons}>
      <Button label={t("people.clubs.detail.seeOffers")} onPress={see} />
      <Button kind="quiet" label={t("people.clubs.detail.post")} onPress={post} />
    </View>
  );
}

function Invite({ club: { name, link } }: { readonly club: Club }) {
  const { t } = useI18n();
  const { copied, share } = useShare();
  const [showsQr, setShowsQr] = useState(false);
  return (
    <View style={styles.buttons}>
      <Button
        kind="quiet"
        {...(copied && { icon: "check" })}
        label={t(copied ? "common.actions.copied" : "people.clubs.detail.shareLink")}
        onPress={() => void share(link)}
      />
      <Button kind="quiet" icon="qr" label={t("people.clubs.detail.showQr")} onPress={() => setShowsQr(true)} />
      <Sheet open={showsQr} onClose={() => setShowsQr(false)} title={name} intro={t("people.clubs.detail.shareNote")}>
        <View style={styles.qr}>
          <QrCode value={link} label={t("common.a11y.showQr")} />
        </View>
      </Sheet>
    </View>
  );
}

function Leave({ club: { id, name } }: { readonly club: Club }) {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  const [isAsking, setIsAsking] = useState(false);
  return (
    <>
      <Button
        kind={isWide ? "quiet" : "text"}
        small={isWide}
        danger
        label={t("people.clubs.detail.leave")}
        onPress={() => setIsAsking(true)}
        style={styles.leave}
      />
      <ConfirmSheet
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title={t("people.clubs.leaveConfirm.title", { club: name })}
        body={t("people.clubs.leaveConfirm.body")}
        confirm={t("people.clubs.leaveConfirm.confirm")}
        danger
        onConfirm={() => {
          router.dismissTo("/people");
          model.clubs.leave(id);
        }}
      />
    </>
  );
}

function ClubPage({ club }: { readonly club: Club }) {
  const { t } = useI18n();
  const goBack = useDetailBack("/people");
  const { isWide } = useRoom();
  return (
    <Screen maxWidth={TWO_COLUMNS} header={!isWide && <BackHeader onBack={goBack} />}>
      <Head club={club} />
      <Columns rowGap={16}>
        <>
          <Offers club={club} />
          <InfoRow icon="people">{t("people.clubs.detail.membersNote")}</InfoRow>
        </>
        <>
          <Invite club={club} />
          <InfoRow icon="alert">{t("people.clubs.detail.shareNote")}</InfoRow>
          <Leave club={club} />
        </>
      </Columns>
    </Screen>
  );
}

export function ClubScreen({ id }: { readonly id: string }) {
  const page = useClub(id);
  if (page.state !== "ready") return <NotReady state={page.state} list="/people" />;
  return <ClubPage key={id} club={page.club} />;
}

const styles = StyleSheet.create({
  head: { gap: 16, paddingBottom: 20 },
  buttons: { gap: 8 },
  qr: { alignItems: "center", paddingBottom: 20 },
  leave: { marginTop: 16 },
});

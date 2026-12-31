import { useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Invite, model, type NamedPerson, useSession } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { ClubArt, Crowd } from "@/ui/art/Crowd";
import { Button, type ButtonProps } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, InfoRow, Intro } from "@/ui/Notes";
import { ClubPicture } from "@/ui/Photo";
import { Screen } from "@/ui/Screen";
import { SheetScreen, useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { openedInvite } from "../parts/openedInvite";
import { useWithAccount } from "../parts/useWithAccount";
import { NewFriendFields } from "./NewFriendFields";
import { type FriendInvite, useNewFriend } from "./useNewFriend";

const NARROW = 512;

type Club = Extract<Invite, { type: "club" }>;

/** A page of its own on a phone and without an account, a dialog over the market everywhere else. */
const useIsDialog = () => {
  const [hadAccount] = useState(useSession().state === "ready");
  return useRoom().isWide && hadAccount;
};

function InvitePage({
  title,
  body,
  art,
  picture,
  footer,
  onClose,
  children,
}: {
  readonly title: string;
  readonly body?: string;
  readonly art: ReactNode;
  /** In a dialog it stands beside the text, instead of the art. */
  readonly picture?: ReactNode;
  readonly footer: ReactNode;
  /** Without it there is only the button. */
  readonly onClose?: () => void;
  readonly children?: ReactNode;
}) {
  if (useIsDialog())
    return (
      <SheetScreen fallback="/market" title={title} art={picture ? undefined : art} footer={footer}>
        {(picture || body) && (
          <View style={styles.about}>
            {picture}
            <Text variant="large" colour="ink2" style={styles.body}>
              {body}
            </Text>
          </View>
        )}
        {children}
      </SheetScreen>
    );
  return (
    <Screen maxWidth={NARROW} header={<BackHeader icon="close" onBack={onClose} />} footer={footer}>
      {art}
      <View style={styles.intro}>
        <Intro title={title}>{body}</Intro>
      </View>
      {children}
    </Screen>
  );
}

function CloseButton({ onClose, ...button }: Pick<ButtonProps, "kind" | "label"> & { readonly onClose: () => void }) {
  const closeSheet = useCloseSheet();
  const isDialog = useIsDialog();
  return <Button {...button} onPress={isDialog ? () => closeSheet() : onClose} />;
}

function ClubInvite({ invite, onClose }: { readonly invite: Club; readonly onClose: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const [hasFailed, setHasFailed] = useState(false);
  const join = useWithAccount(() => {
    const outcome = model.clubs.join(invite.link);
    if (outcome.ok) router.replace({ pathname: "/club/[id]", params: { id: outcome.value } });
    else setHasFailed(true);
  });
  const openMarket = () => router.dismissTo("/market");

  const art = <ClubArt name={invite.name} seed={invite.circle} />;
  if (invite.problem !== null)
    return (
      <InvitePage
        title={t("bringPeople.clubConfirm.errors.alreadyMember", { club: invite.name })}
        art={art}
        onClose={onClose}
        footer={<Button label={t("bringPeople.result.openMarket")} onPress={openMarket} />}
      />
    );
  return (
    <InvitePage
      title={t("bringPeople.clubConfirm.title", { club: invite.name })}
      body={t("bringPeople.clubConfirm.body")}
      art={art}
      picture={<ClubPicture name={invite.name} seed={invite.circle} size={72} />}
      onClose={onClose}
      footer={
        <>
          <Button label={t("bringPeople.clubConfirm.join")} busy={join.isWaiting && !hasFailed} onPress={join.start} />
          <CloseButton kind="text" label={t("bringPeople.clubConfirm.decline")} onClose={onClose} />
        </>
      }
    >
      <Tile style={styles.notes}>
        <InfoRow icon="alert">{t("people.clubs.detail.shareNote")}</InfoRow>
        <InfoRow icon="server" title={t("bringPeople.clubConfirm.relaysHeading")}>
          {[...invite.relays, t("bringPeople.clubConfirm.relaysNote")].join("\n")}
        </InfoRow>
      </Tile>
      {hasFailed && <ErrorLine>{t("bringPeople.clubConfirm.errors.invalidLink")}</ErrorLine>}
    </InvitePage>
  );
}

function FriendInvitePage({ invite, onClose }: { readonly invite: FriendInvite; readonly onClose: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const [added, setAdded] = useState<NamedPerson | null>(null);
  const friend = useNewFriend(invite, setAdded);
  const add = useWithAccount(() => void friend.add());
  const art = <Crowd picture="three" height={170} />;

  if (added)
    return (
      <InvitePage
        title={t("bringPeople.qr.success.title")}
        body={t("bringPeople.qr.success.body", { name: added.name })}
        art={art}
        footer={<Button label={t("common.actions.done")} onPress={() => router.dismissTo("/people")} />}
      />
    );
  const isUseless = friend.problem !== null && friend.problem !== "no name";
  return (
    <InvitePage
      title={t("bringPeople.qr.confirm.title", { name: invite.name })}
      art={art}
      onClose={onClose}
      footer={
        isUseless ? (
          <CloseButton label={t("common.actions.close")} onClose={onClose} />
        ) : (
          <>
            <Button
              label={t("bringPeople.qr.confirm.addButton")}
              busy={friend.isAdding || add.isWaiting}
              disabled={!friend.canAdd}
              onPress={add.start}
            />
            <CloseButton kind="text" label={t("bringPeople.clubConfirm.decline")} onClose={onClose} />
          </>
        )
      }
    >
      <NewFriendFields friend={friend} />
    </InvitePage>
  );
}

/** An opened link. Nothing is joined and nobody is added before the button. */
export function InviteScreen({ link: given }: { readonly link?: string | undefined }) {
  const { t } = useI18n();
  const hasAccount = useSession().state === "ready";
  const close = useGoBack(hasAccount ? "/market" : "/welcome");
  // Read once. After joining, the same link would say that I am a member.
  const [{ link, invite }] = useState(() => {
    const opened = given ?? openedInvite();
    return { link: opened, invite: model.invites.read(opened) };
  });

  if (invite.type === "club") return <ClubInvite invite={invite} onClose={close} />;
  if (invite.type === "friend") return <FriendInvitePage invite={invite} onClose={close} />;
  const isClub = /(^vextr:|\/)\/*club/.test(link);
  return (
    <Screen
      maxWidth={NARROW}
      header={<BackHeader icon="close" onBack={close} />}
      footer={<Button label={t("common.actions.close")} onPress={close} />}
    >
      <Crowd picture="alone" />
      <View style={styles.intro} />
      <ErrorLine>
        {t(isClub ? "bringPeople.clubConfirm.errors.invalidLink" : "bringPeople.qr.errors.invalidCode")}
      </ErrorLine>
    </Screen>
  );
}

const styles = StyleSheet.create({
  about: { flexDirection: "row", alignItems: "flex-start", gap: 16, paddingHorizontal: 4, paddingBottom: 16 },
  body: { flex: 1 },
  intro: { paddingTop: 18 },
  notes: { paddingBottom: 14, paddingHorizontal: 12, paddingTop: 2 },
});

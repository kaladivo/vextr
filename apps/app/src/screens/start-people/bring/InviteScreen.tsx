import { useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Invite, model, type NamedPerson, useSession } from "@/model";
import { hasOwnStorage, isInstalled } from "@/shell/install";
import { useGoBack } from "@/shell/navigation";
import { ClubArt, Crowd } from "@/ui/art/Crowd";
import { Button, type ButtonProps } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { ErrorLine, InfoRow, Intro } from "@/ui/Notes";
import { Logo } from "@/ui/Logo";
import { ClubPicture } from "@/ui/Photo";
import { openApp } from "@/ui/openApp";
import { Screen } from "@/ui/Screen";
import { SheetScreen, useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { useIsInFront } from "@/ui/sheet/removal";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { useAndroidBack } from "@/ui/useAndroidBack";
import { usesMouse } from "@/ui/usesMouse";
import { AfterFriend } from "../parts/AfterFriend";
import { inviteRoute, openedInvite } from "../parts/openedInvite";
import { useShare } from "../parts/share";
import { useWithAccount } from "../parts/useWithAccount";
import { RulesScreen } from "../start/RulesScreen";
import { useFriendStatus } from "./friendWords";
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
  const { t } = useI18n();
  // For many people this is the first page of Vextr they ever see.
  const { state } = useSession();
  const isFirst = state !== "ready";
  const isDialog = useIsDialog();
  // In the place of the invite, which goes on after the answer.
  if (state === "rules") return <RulesScreen />;
  if (isDialog)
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
      <View style={styles.intro} accessibilityLiveRegion="polite">
        {isFirst && <Logo />}
        <Intro title={title}>{[body, isFirst && t("start.welcome.promise")].filter(Boolean).join("\n\n") || undefined}</Intro>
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

/** This browser may be new for somebody who has an account elsewhere. */
function RestoreFirst({ link }: { readonly link: string }) {
  const { t } = useI18n();
  const router = useRouter();
  if (useSession().state !== "none") return null;
  const restore = () => {
    inviteRoute(link);
    router.push("/restore");
  };
  return <Button kind="text" label={t("start.welcome.alreadyUse")} onPress={restore} />;
}

/** A link opens the browser, also on a phone that has the app and the account in it. */
function OpenInApp({ invite: { link, appLink } }: { readonly invite: { readonly link: string; readonly appLink: string } }) {
  const { t } = useI18n();
  const { copied, copy } = useShare();
  const hasAccount = useSession().state === "ready";
  if (Platform.OS !== "web" || usesMouse || hasAccount || isInstalled) return null;
  // No link opens an app that was added to the home screen there.
  const [question, label, act] = hasOwnStorage
    ? ([t("account.install.openedElsewhere"), t(copied ? "common.actions.copied" : "account.install.copyLink"), () => void copy(link)] as const)
    : ([t("bringPeople.qr.app.question"), t("bringPeople.qr.app.open"), () => void openApp(appLink)] as const);
  return (
    <View style={styles.app}>
      <Text colour="ink2" style={styles.body}>
        {question}
      </Text>
      <Button small kind="quiet" label={label} onPress={act} />
    </View>
  );
}

function ClubInvite({ invite, onClose }: { readonly invite: Club; readonly onClose: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const [hasFailed, setHasFailed] = useState(false);
  const join = useWithAccount(async () => {
    const outcome = model.clubs.join(invite.link);
    await model.app.saved();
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
          <RestoreFirst link={invite.link} />
          <CloseButton kind="text" label={t("bringPeople.clubConfirm.decline")} onClose={onClose} />
        </>
      }
    >
      <Tile style={styles.notes}>
        <InfoRow icon="alert">{t("people.clubs.detail.shareNote")}</InfoRow>
        {invite.relays.length > 0 && (
          <InfoRow icon="server" title={t("bringPeople.clubConfirm.relaysHeading")}>
            {[...invite.relays, t("bringPeople.clubConfirm.relaysNote")].join("\n")}
          </InfoRow>
        )}
      </Tile>
      <OpenInApp invite={invite} />
      {hasFailed && <ErrorLine>{t("bringPeople.clubConfirm.errors.invalidLink")}</ErrorLine>}
    </InvitePage>
  );
}

function AddedPage({ friend }: { readonly friend: NamedPerson }) {
  return <InvitePage {...useFriendStatus(friend)} art={friendArt} footer={<AfterFriend />} />;
}

const friendArt = <Crowd picture="three" height={170} />;

function FriendInvitePage({ invite, onClose }: { readonly invite: FriendInvite; readonly onClose: () => void }) {
  const { t } = useI18n();
  const [added, setAdded] = useState(invite.friend);
  const friend = useNewFriend(invite, setAdded);
  const add = useWithAccount(friend.add);
  // Nothing new to agree to. The link only repairs a friendship that waits.
  useEffect(() => {
    if (invite.friend) void model.invites.addFriend(invite.link, { nickname: "", myName: "" });
  }, [invite]);

  if (added) return <AddedPage friend={added} />;
  const isUseless = friend.problem !== null && friend.problem !== "no name";
  return (
    <InvitePage
      title={t("bringPeople.qr.confirm.title", { name: invite.name })}
      art={friendArt}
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
            <RestoreFirst link={invite.link} />
            <CloseButton kind="text" label={t("bringPeople.clubConfirm.decline")} onClose={onClose} />
          </>
        )
      }
    >
      <NewFriendFields friend={friend} />
      {!isUseless && <OpenInApp invite={invite} />}
    </InvitePage>
  );
}

/** An opened link. Nothing is joined and nobody is added before the button. */
export function InviteScreen({ link: given }: { readonly link?: string | undefined }) {
  const { t } = useI18n();
  const { state } = useSession();
  const close = useGoBack(state === "ready" ? "/market" : "/welcome");
  const isInFront = useIsInFront();
  useAndroidBack(close, Platform.OS !== "web" && isInFront && state !== "rules");
  // Read once. After joining, the same link would say that I am a member.
  const [{ link, invite }] = useState(() => {
    // Android may close the page and open it again without its address.
    if (given) inviteRoute(given);
    const opened = openedInvite();
    return { link: opened, invite: model.invites.read(opened) };
  });

  if (invite.type === "club") return <ClubInvite invite={invite} onClose={close} />;
  if (invite.type === "friend") return <FriendInvitePage invite={invite} onClose={close} />;
  const isClub = /(^vextr:|\/)\/*club/.test(link);
  const problem = isClub
    ? "bringPeople.clubConfirm.errors.invalidLink"
    : link === ""
      ? "bringPeople.qr.errors.noLink"
      : "bringPeople.qr.errors.invalidCode";
  return (
    <Screen
      maxWidth={NARROW}
      header={<BackHeader icon="close" onBack={close} />}
      footer={<Button label={t("common.actions.close")} onPress={close} />}
    >
      <Crowd picture="alone" />
      <View style={styles.intro} />
      <ErrorLine>{t(problem)}</ErrorLine>
    </Screen>
  );
}

const styles = StyleSheet.create({
  about: { flexDirection: "row", alignItems: "flex-start", gap: 16, paddingHorizontal: 4, paddingBottom: 16 },
  body: { flex: 1 },
  app: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 20, paddingHorizontal: 4 },
  intro: { paddingTop: 18, gap: 8 },
  notes: { paddingBottom: 14, paddingHorizontal: 12, paddingTop: 2 },
});

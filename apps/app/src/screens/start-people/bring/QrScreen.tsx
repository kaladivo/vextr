import { getStringAsync } from "expo-clipboard";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { model, type NamedPerson, useCamera, useMyCode } from "@/model";
import { useGoBack } from "@/shell/navigation";
import { Crowd } from "@/ui/art/Crowd";
import { Button } from "@/ui/Button";
import { TextTabs } from "@/ui/Chip";
import { Field } from "@/ui/Field";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { ErrorLine, Intro, SectionHeading } from "@/ui/Notes";
import { SettingsRow } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Sheet, useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { AfterFriend } from "../parts/AfterFriend";
import { Columns, TWO_COLUMNS } from "../parts/Columns";
import { inviteRoute } from "../parts/openedInvite";
import { canShare, useShare } from "../parts/share";
import { useFriendProblemWords, useFriendStatus } from "./friendWords";
import { MyCodePanel, Nickname } from "./MyCodePanel";
import { NewFriendFields } from "./NewFriendFields";
import { ScanPanel } from "./ScanPanel";
import { type FriendInvite, type NewFriend, useNewFriend } from "./useNewFriend";

type Way = "code" | "scan" | "link";

function AddButtons({ friend }: { readonly friend: NewFriend }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  return (
    <>
      <Button
        label={t("bringPeople.qr.confirm.addButton")}
        busy={friend.isAdding}
        disabled={!friend.canAdd || friend.problem !== null}
        onPress={() => void friend.add()}
      />
      <Button kind="text" label={t("common.actions.cancel")} onPress={() => close()} />
    </>
  );
}

function Added({ friend, onAgain }: { readonly friend: NamedPerson; readonly onAgain: () => void }) {
  const { title, body } = useFriendStatus(friend);
  return (
    <Screen header={<BackHeader />} footer={<AfterFriend onAnother={onAgain} />}>
      <Crowd picture="three" height={170} />
      <View style={styles.added} accessibilityLiveRegion="polite">
        <Intro title={title}>{body}</Intro>
      </View>
    </Screen>
  );
}

/** My code for a friend, their code with the camera, or a link instead of both. */
export function QrScreen({ from }: { readonly from?: Way | undefined }) {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  const goBack = useGoBack("/bring");
  const problemWords = useFriendProblemWords();
  const myCode = useMyCode();
  const camera = useCamera();
  const { copied, copy, share } = useShare();
  const [view, setView] = useState<Way>(from ?? "code");
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [invite, setInvite] = useState<FriendInvite | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [added, setAdded] = useState<NamedPerson | null>(null);
  const friend = useNewFriend(invite, (person) => {
    setIsAsking(false);
    setAdded(person);
  });

  const read = (text: string) => {
    const next = model.invites.read(text);
    if (next.type === "club") return router.push(inviteRoute(next.link));
    if (next.type === "unknown") return setProblem(problemWords("unknown"));
    if (next.friend) {
      void model.invites.addFriend(next.link, { nickname: "", myName: "" });
      return setAdded(next.friend);
    }
    if (next.problem) return setProblem(problemWords(next.problem));
    setProblem(null);
    setInvite(next);
    setIsAsking(true);
  };
  const paste = async () => {
    const text = (await getStringAsync().catch(() => "")).trim();
    if (text === "") return;
    setTyped(text);
    read(text);
  };
  const show = (next: Way) => {
    setView(next);
    if (next === "scan" && camera === "not asked") void model.app.askForCamera();
    setProblem(null);
  };

  if (added)
    return (
      <Added
        friend={added}
        onAgain={() => {
          setAdded(null);
          show(view);
          setTyped("");
        }}
      />
    );

  const linkField = (
    <>
      <Field
        label={t("bringPeople.qr.pasteLinkLabel")}
        placeholder={t("bringPeople.qr.pasteLinkPlaceholder")}
        value={typed}
        onChange={(text) => {
          setTyped(text);
          setProblem(null);
        }}
        invalid={problem !== null}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        inputMode="url"
        enterKeyHint="go"
        autoFocus
        onSubmitEditing={() => read(typed)}
        trailing={
          typed === "" && <Button small kind="raised" label={t("start.restore.paste")} onPress={() => void paste()} />
        }
      />
      {problem && <ErrorLine>{problem}</ErrorLine>}
    </>
  );
  const linkButton = (
    <Button label={t("bringPeople.qr.pasteSubmit")} disabled={typed.trim() === ""} onPress={() => read(typed)} />
  );
  const isReady = myCode.state === "ready";
  const scan = <ScanPanel onRead={read} onLink={() => show("link")} isPaused={isAsking} problem={problem} />;
  const code = myCode.state === "needs name" ? <Nickname key="first" code={myCode} /> : <MyCodePanel code={myCode} />;

  const footer =
    view === "link" ? (
      linkButton
    ) : view === "code" && isReady ? (
      <Button
        label={
          copied ? t("common.actions.copied") : t(canShare ? "bringPeople.qr.shareLink" : "bringPeople.qr.copyLink")
        }
        {...(copied && { icon: "check" })}
        onPress={() => void (canShare ? share(t("people.inviteMessage", { link: myCode.link })) : copy(myCode.link))}
      />
    ) : view === "code" && myCode.state === "used" ? (
      <AfterFriend onAnother={model.invites.newCode} />
    ) : undefined;

  return (
    <Screen maxWidth={TWO_COLUMNS} header={<BackHeader onBack={goBack} />} footer={isWide ? undefined : footer}>
      <Intro title={t("bringPeople.qr.title")}>{t("bringPeople.qr.subtitle")}</Intro>
      {isWide ? (
        <Columns>
          <View>{view === "scan" ? scan : code}</View>
          <View style={styles.side}>
            {myCode.state === "used" && view === "code" && (
              <View style={styles.pasted}>
                <AfterFriend onAnother={model.invites.newCode} />
              </View>
            )}
            {(isReady || myCode.state === "expired") && <Nickname code={myCode} />}
            {isReady && (
              <View>
                <SectionHeading>{t("bringPeople.qr.orSendLink")}</SectionHeading>
                <Tile style={styles.link}>
                  <Text numberOfLines={1} style={styles.grow}>
                    {myCode.link.replace(/^https:\/\//, "")}
                  </Text>
                  <Button
                    small
                    label={t(copied ? "common.actions.copied" : "common.actions.copy")}
                    spokenLabel={t(copied ? "common.actions.copied" : "bringPeople.qr.copyLink")}
                    onPress={() => void copy(myCode.link)}
                  />
                </Tile>
              </View>
            )}
            <Joined>
              {view === "scan" ? (
                <SettingsRow icon="qr" label={t("bringPeople.qr.tabs.myCode")} onPress={() => show("code")} />
              ) : (
                <SettingsRow icon="camera" label={t("bringPeople.qr.scanWithCamera")} onPress={() => show("scan")} />
              )}
              {view !== "link" && (
                <SettingsRow icon="nodes" label={t("bringPeople.qr.haveLink")} onPress={() => show("link")} />
              )}
            </Joined>
            {view === "link" && (
              <View style={styles.pasted}>
                <View>{linkField}</View>
                {linkButton}
              </View>
            )}
          </View>
        </Columns>
      ) : (
        <>
          <TextTabs
            tabs={[
              { name: "code", label: t("bringPeople.qr.tabs.myCode") },
              { name: "scan", label: t("bringPeople.qr.tabs.scan") },
              { name: "link", label: t("bringPeople.qr.tabs.link") },
            ]}
            chosen={view}
            onChoose={show}
          />
          <View style={styles.panel}>
            {view === "scan" ? scan : view === "link" ? <View>{linkField}</View> : code}
            {view === "code" && myCode.state !== "needs name" && myCode.state !== "used" && <Nickname code={myCode} />}
          </View>
        </>
      )}
      <Sheet
        open={isAsking}
        onClose={() => {
          setIsAsking(false);
          friend.forget();
        }}
        title={t("bringPeople.qr.confirm.title", { name: invite?.name ?? "" })}
        footer={<AddButtons friend={friend} />}
      >
        <View style={styles.sheet}>
          <NewFriendFields friend={friend} />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  added: { paddingTop: 18 },
  panel: { gap: 10, paddingTop: 14 },
  side: { gap: 14 },
  link: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56, paddingLeft: 14, paddingRight: 6 },
  grow: { flex: 1, minWidth: 0 },
  pasted: { gap: 8 },
  sheet: { paddingBottom: 12 },
});

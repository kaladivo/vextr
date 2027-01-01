import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import { type Friend, type FriendSource, model, useFriend, useFriends } from "@/model";
import { useDetailBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Icon, type IconName } from "@/ui/Icon";
import { IconButton } from "@/ui/IconButton";
import { Joined } from "@/ui/Joined";
import { Snack } from "@/ui/Messages";
import { InfoRow } from "@/ui/Notes";
import { ContactPicture, ShowPictures } from "../parts/ContactPicture";
import { Row, SwitchRow } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { Columns, TWO_COLUMNS } from "../parts/Columns";
import { ConfirmSheet } from "@/screens/shared/ConfirmSheet";
import { DetailHead } from "../parts/DetailHead";
import { NotReady } from "../parts/NotReady";
import { shortNpub } from "../parts/shorten";
import { waitingKey } from "./friendWords";
import { QuestionCard } from "./QuestionCard";
import { RenameSheet } from "./RenameSheet";

const icons: Readonly<Record<FriendSource, IconName>> = { phone: "phone", nostr: "nodes", qr: "qr" };

function Details({ details }: Pick<Friend, "details">) {
  const { t } = useI18n();
  return (
    <Joined>
      {details.map(({ source, value }) => {
        const name = t(`people.sources.${source}`);
        return (
          <Row
            key={source}
            compact
            leading={<Icon name={icons[source]} size={20} colour="ink2" />}
            trailing={value !== null && <Text colour="ink2">{name}</Text>}
          >
            <Text strong selectable>
              {value === null ? name : source === "nostr" ? shortNpub(value) : value}
            </Text>
          </Row>
        );
      })}
    </Joined>
  );
}

function LeaveOut({ friend: { id, leftOut } }: { readonly friend: Friend }) {
  const { t } = useI18n();
  return (
    <Tile style={styles.leaveOut}>
      <SwitchRow
        background="none"
        title={t("people.friendDetail.leaveOutLabel")}
        on={leftOut}
        onChange={(isOn) => model.people.leaveOut(id, isOn)}
      />
      <Text variant="meta" colour="ink2" style={styles.leaveOutNote}>
        {t("people.friendDetail.leaveOutNote")}
      </Text>
    </Tile>
  );
}

const isSameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function Leaving({ friend: { id, name } }: { readonly friend: Friend }) {
  const { t } = useI18n();
  const router = useRouter();
  const { isWide } = useRoom();
  const [asks, setAsks] = useState<"remove" | "block" | null>(null);
  // Nothing ties a friend from a link to a saved number, so one person can be here twice.
  const hasNamesake = useFriends(name).some((other) => other.id !== id && isSameName(other.name, name));
  const bodyOf = (question: "removeConfirm" | "blockConfirm") =>
    [t(`people.friendDetail.${question}.body`, { name }), hasNamesake && t("people.friendDetail.namesake", { name })].filter(Boolean).join("\n\n");
  const small = isWide && { small: true, grow: true };
  const act = (action: (id: string) => void) => () => {
    router.dismissTo("/people");
    action(id);
  };
  return (
    <>
      <View style={isWide ? styles.sideBySide : styles.below}>
        <Button kind="quiet" label={t("people.friendDetail.remove")} onPress={() => setAsks("remove")} {...small} />
        <Button
          kind={isWide ? "quiet" : "text"}
          danger
          label={t("people.friendDetail.block")}
          onPress={() => setAsks("block")}
          {...small}
        />
      </View>
      <ConfirmSheet
        open={asks === "remove"}
        onClose={() => setAsks(null)}
        title={t("people.friendDetail.removeConfirm.title", { name })}
        body={bodyOf("removeConfirm")}
        confirm={t("people.friendDetail.removeConfirm.confirm")}
        danger
        onConfirm={act(model.people.remove)}
      />
      <ConfirmSheet
        open={asks === "block"}
        onClose={() => setAsks(null)}
        title={t("people.friendDetail.blockConfirm.title", { name })}
        body={bodyOf("blockConfirm")}
        confirm={t("people.friendDetail.blockConfirm.confirm")}
        danger
        onConfirm={act(model.people.block)}
      />
    </>
  );
}

function FriendPage({ friend }: { readonly friend: Friend }) {
  const { t } = useI18n();
  const router = useRouter();
  const goBack = useDetailBack("/people");
  const { isWide } = useRoom();
  const [isRenaming, setIsRenaming] = useState(false);
  const [hasKeptOld, setHasKeptOld] = useState(false);
  const { id, name, question, details, isWaiting, phone } = friend;
  const rename = () => setIsRenaming(true);
  return (
    <View style={styles.grow}>
      <Screen
        maxWidth={TWO_COLUMNS}
        header={
          !isWide && (
            <BackHeader
              onBack={goBack}
              action={<IconButton icon="edit" label={t("people.friendDetail.rename")} onPress={rename} />}
            />
          )
        }
        {...(!isWide && { footer: <Leaving friend={friend} /> })}
      >
        <DetailHead
          picture={<ContactPicture id={id} name={name} size={94} />}
          name={name}
          note={isWaiting ? t(waitingKey(friend.sources)) : t("common.connection.directFriend")}
          onEdit={rename}
          editLabel={t("people.friendDetail.rename")}
        />
        <ShowPictures ids={[id]} />
        {question && <QuestionCard question={question} onAnswer={(isYes) => setHasKeptOld(!isYes)} />}
        <Columns rowGap={16}>
          <>
            <Details details={details} />
            {isWaiting && details.some(({ source }) => source === "qr") ? (
              <View style={styles.waiting}>
                <InfoRow icon="time">{t("bringPeople.qr.waiting.body", { name })}</InfoRow>
                <Button
                  kind="quiet"
                  label={t("bringPeople.qr.waiting.pasteNew")}
                  onPress={() => router.push("/bring/qr?show=link")}
                />
              </View>
            ) : isWaiting ? (
              <InfoRow icon="time">
                {t(phone === null ? "people.friendDetail.noAnswerNostrNote" : "people.friendDetail.noAnswerNote", { name })}
              </InfoRow>
            ) : (
              <InfoRow icon="hidden">{t("people.friendDetail.hiddenNote")}</InfoRow>
            )}
          </>
          <>
            <LeaveOut friend={friend} />
            {isWide && <Leaving friend={friend} />}
          </>
        </Columns>
      </Screen>
      <RenameSheet
        open={isRenaming}
        current={name}
        onClose={() => setIsRenaming(false)}
        onSave={(next) => model.people.rename(id, next)}
      />
      {hasKeptOld && <Snack text={t("people.keyChange.rejectedNote")} onEnd={() => setHasKeptOld(false)} />}
    </View>
  );
}

export function FriendScreen({ id }: { readonly id: string }) {
  const page = useFriend(id);
  if (page.state !== "ready") return <NotReady state={page.state} list="/people" />;
  // A key for each friend, so that one name is never in the sheet of another.
  return <FriendPage key={id} friend={page.friend} />;
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  waiting: { gap: 12 },
  leaveOut: { paddingBottom: 14 },
  leaveOutNote: { paddingHorizontal: 14 },
  sideBySide: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 12 },
  below: { gap: 4 },
});

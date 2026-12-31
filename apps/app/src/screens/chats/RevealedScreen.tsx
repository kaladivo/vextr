import { setStringAsync } from "expo-clipboard";
import { Redirect, useIsFocused, useRouter } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { keepTogether, useI18n } from "@/i18n";
import { firstName } from "@/i18n/words";
import { type Chat, type Id, model, type RevealedPerson, useChat, useMyDetails } from "@/model";
import { usePhotoSource } from "@/screens/shared/usePhotoSource";
import { useGoBack } from "@/shell/navigation";
import { MyPicture } from "@/shell/MyPicture";
import { RevealScene } from "@/ui/art/Scene";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Icon } from "@/ui/Icon";
import { InfoRow, SectionHeading } from "@/ui/Notes";
import { lookOf } from "@/ui/people/look";
import { Initials } from "@/ui/Photo";
import { Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { SheetScreen, useCloseSheet } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { useRoom } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { AddFriendSheet } from "./AddFriendSheet";
import { AskFriendSheet } from "@/screens/shared/AskFriendSheet";
import { friendToAsk } from "@/screens/shared/Connections";
import { NoChatSheet } from "./NoChatSheet";
import { fieldWords, shortNpub } from "./words";

/** The opening is shown once. After that both leaves are open from the start. */
const seen = new Set<Id>();

export function RevealedScreen({ id }: { readonly id: string }) {
  const page = useChat(id);
  if (page.state !== "ready") return <NoChatSheet isLoading={page.state === "loading"} />;
  const { theirs, question } = page.chat.reveal;
  if (!theirs && question.state !== "waiting for theirs")
    return <Redirect href={{ pathname: "/chat/[id]", params: { id } }} />;
  return <Revealed chat={page.chat} />;
}

function Revealed({ chat }: { readonly chat: Chat }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { hasRail, isShort } = useRoom();
  const { id, person, reveal, unread } = chat;
  const { theirs, sent } = reveal;
  const fallback = { pathname: "/chat/[id]", params: { id } } as const;
  const goBack = useGoBack(fallback);
  // The room of the start, because in a browser the keyboard makes the window short and would close the sheet it is for.
  const [start] = useState(() => ({ isWaiting: theirs === null, isSeen: seen.has(id), isShort }));
  const photo = usePhotoSource(theirs?.photo ?? null);
  const isOpen = theirs !== null;
  const isFocused = useIsFocused();
  useEffect(() => {
    if (isOpen) seen.add(id);
  }, [id, isOpen]);
  useEffect(() => {
    if (isFocused && unread > 0) model.chats.markRead(id);
  }, [id, isFocused, unread]);

  const name = theirs?.name ?? null;
  const title = !theirs
    ? t("chats.reveal.waitingTitle")
    : name
      ? t("chats.reveal.thisIs", { name: firstName(name) })
      : t("chats.reveal.revealed.title");
  const text = theirs
    ? t("chats.reveal.bothSee", { fields: fieldWords(i18n, sent) })
    : `${t("chats.reveal.waitingTheirValues")} ${t("chats.reveal.waitingNote")}`;
  const scene = {
    look: lookOf(person.avatar),
    photo: photo ?? "none",
    waiting: !theirs,
    startsOpen: !theirs || (start.isSeen && !start.isWaiting),
  } as const;
  const details = theirs ? <Theirs person={theirs} /> : <Waiting chat={chat} />;

  if (hasRail)
    return (
      <SheetScreen
        fallback={fallback}
        title={title}
        intro={text}
        art={<RevealScene {...scene} fills />}
        sideArt={<RevealScene {...scene} fills />}
        {...(theirs && { width: 800, artWidth: 360 })}
        footer={<ClosingActions chat={chat} />}
      >
        {details}
      </SheetScreen>
    );
  // On a small screen the other buttons would leave no room for what they showed.
  const hasMoreInside = start.isShort && theirs !== null;
  return (
    <Screen
      header={<BackHeader icon="close" onBack={goBack} />}
      footer={
        <>
          {theirs && !hasMoreInside && <More chat={chat} theirs={theirs} />}
          <Back isOnly={theirs === null || hasMoreInside} onPress={goBack} />
        </>
      }
    >
      <RevealScene {...scene} />
      <View style={styles.words} accessibilityLiveRegion="polite">
        <Text variant="heading">{title}</Text>
        <Text variant="large" colour="ink2">
          {keepTogether(text)}
        </Text>
      </View>
      {details}
      {hasMoreInside && (
        <View style={styles.inside}>
          <More chat={chat} theirs={theirs} />
        </View>
      )}
    </Screen>
  );
}

function ClosingActions({ chat }: { readonly chat: Chat }) {
  const close = useCloseSheet();
  const { theirs } = chat.reveal;
  return (
    <>
      {theirs && <More chat={chat} theirs={theirs} />}
      <Back isOnly={theirs === null} onPress={() => close()} />
    </>
  );
}

function Theirs({ person }: { readonly person: RevealedPerson }) {
  const { t } = useI18n();
  const { isNarrow } = useRoom();
  const { name, photo, phone, npub } = person;
  const chosenByThem = t("chats.reveal.chosenByThem");
  const chosenLabel =
    name && photo
      ? "chats.reveal.fields.nameAndPhoto"
      : name
        ? "chats.reveal.fields.name"
        : "chats.reveal.fields.photo";
  return (
    <Tile>
      {(name || photo) && (
        <Row
          background="none"
          trailing={
            isNarrow ? undefined : (
              <Text variant="meta" colour="ink2">
                {chosenByThem}
              </Text>
            )
          }
        >
          <RowText
            title={name ?? t(chosenLabel)}
            label={name ? t(chosenLabel) : undefined}
            note={isNarrow ? chosenByThem : undefined}
          />
        </Row>
      )}
      {phone && (
        <Provable
          label={t("chats.reveal.fields.phone")}
          value={phone.number}
          copies={phone.number}
          isVerified={phone.verified}
        />
      )}
      {npub && (
        <Provable
          label={t("chats.reveal.fields.npub")}
          value={shortNpub(npub.npub)}
          copies={npub.npub}
          isVerified={npub.verified}
        />
      )}
    </Tile>
  );
}

/** A tap copies the value. */
function Provable({
  label,
  value,
  copies,
  isVerified,
}: {
  readonly label: string;
  readonly value: string;
  readonly copies: string;
  readonly isVerified: boolean;
}) {
  const { t } = useI18n();
  const [isCopied, setIsCopied] = useState(false);
  const proof = t(isVerified ? "chats.reveal.revealed.verified" : "chats.reveal.revealed.notVerified");
  return (
    <Row
      background="none"
      onPress={() => {
        void setStringAsync(copies);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      }}
      aria-label={[label, value, isCopied ? t("common.actions.copied") : proof, t("common.a11y.copy")].join(", ")}
      trailing={
        isCopied ? (
          <Text variant="meta" strong>
            {t("common.actions.copied")}
          </Text>
        ) : (
          <View style={styles.proof}>
            {isVerified && <Icon name="check" size={16} colour="ok" />}
            <Text variant="meta" strong={isVerified} colour={isVerified ? "ok" : "ink2"}>
              {proof}
            </Text>
          </View>
        )
      }
    >
      <RowText title={value} label={label} />
    </Row>
  );
}

function Waiting({ chat: { reveal } }: { readonly chat: Chat }) {
  const { t } = useI18n();
  const mine = useMyDetails();
  const { sent } = reveal;
  const values = [
    sent.includes("phone") && mine.phone,
    sent.includes("npub") && mine.npub && shortNpub(mine.npub),
  ].filter((value) => typeof value === "string");
  const name = sent.includes("name") ? mine.name : null;
  const [title = t("chats.reveal.fields.photo"), ...rest] = [name, ...values].filter((value) => value !== null);
  let picture: ReactNode;
  if (sent.includes("photo")) picture = <MyPicture size={40} />;
  else if (name) picture = <Initials name={name} size={40} />;
  return (
    <>
      <SectionHeading>{t("chats.reveal.theirs")}</SectionHeading>
      <Row compact leading={<Icon name="time" size={20} colour="ink2" />}>
        <Text variant="large" strong>
          {t("chats.reveal.notArrived")}
        </Text>
      </Row>
      <SectionHeading>{t("chats.reveal.youSent")}</SectionHeading>
      <Row leading={picture}>
        <RowText title={title} {...(rest.length > 0 && { note: rest.join(" · ") })} />
      </Row>
    </>
  );
}

function Back({ isOnly, onPress }: { readonly isOnly: boolean; readonly onPress: () => void }) {
  const { t } = useI18n();
  return <Button kind={isOnly ? "quiet" : "text"} label={t("chats.reveal.backToChat")} onPress={onPress} />;
}

/** What can be done with somebody who is no longer hidden. */
function More({
  chat: { id, reveal, connections, phase },
  theirs,
}: {
  readonly chat: Chat;
  readonly theirs: RevealedPerson;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState<"ask" | "add" | null>(null);
  const isFriend = connections.some(({ via }) => via === "friend");
  const friendship = isFriend ? "friends" : reveal.friendship;
  const name = theirs.name && firstName(theirs.name);
  const friend = friendToAsk(connections);
  const sendLink = () => {
    // The link says my name, so it goes only to somebody who knows it.
    const link = reveal.sent.includes("name") ? model.invites.newLink() : null;
    if (link === null) return router.push("/bring/qr");
    model.chats.sendText(id, link, null);
    router.dismissTo({ pathname: "/chat/[id]", params: { id } });
  };
  return (
    <>
      <View style={styles.actions}>
        {friendship === "friends" && <InfoRow icon="check">{t(isFriend ? "common.connection.requestDirectFriend" : "chats.reveal.alreadyFriends")}</InfoRow>}
        {friend && (
          <Button
            icon="message"
            label={
              name
                ? t("chats.reveal.askAbout", { friend: friend.name, name })
                : t("offerDetail.connection.askNamed", { name: friend.name })
            }
            onPress={() => setOpen("ask")}
          />
        )}
        {friendship === "possible" && (
          <Button
            kind={friend ? "quiet" : "main"}
            icon="plus"
            label={t("chats.reveal.postReveal.addFriendButton")}
            onPress={() => setOpen("add")}
          />
        )}
        {friendship === "needs phone or npub" && phase.type === "open" && (
          <Button
            kind={friend ? "quiet" : "main"}
            icon="people"
            label={t("chats.reveal.sendFriendLink")}
            onPress={sendLink}
          />
        )}
      </View>
      <AskFriendSheet friend={open === "ask" ? friend : null} about={name} onClose={() => setOpen(null)} />
      <AddFriendSheet chatId={id} name={theirs.name} open={open === "add"} onClose={() => setOpen(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  words: { gap: 6, paddingHorizontal: 4, paddingTop: 18, paddingBottom: 14 },
  proof: { flexDirection: "row", alignItems: "center", gap: 4 },
  actions: { gap: 8 },
  inside: { paddingTop: 14 },
});

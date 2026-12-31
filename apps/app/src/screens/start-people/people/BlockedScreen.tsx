import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { useI18n } from "@/i18n";
import { model, useBlocked, useChats } from "@/model";
import { chatName, offerLine } from "@/screens/chats/words";
import { PersonPicture } from "@/screens/shared/PersonPicture";
import { useGoBack } from "@/shell/navigation";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { Joined } from "@/ui/Joined";
import { SectionHeading } from "@/ui/Notes";
import { Initials } from "@/ui/Photo";
import { Row, RowText } from "@/ui/Row";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";

export function BlockedScreen() {
  const i18n = useI18n();
  const { t } = i18n;
  const goBack = useGoBack("/people");
  const friends = useBlocked();
  const chats = useChats("").chats.filter(({ note }) => note === "blocked");
  const hasSome = friends.length + chats.length > 0;
  return (
    <Screen header={<BackHeader title={t("people.blocked.heading")} onBack={goBack} />}>
      <Text colour="ink2" style={styles.note}>
        {t(hasSome ? "people.blocked.note" : "people.blocked.empty")}
      </Text>
      {friends.length > 0 && (
        <>
          <SectionHeading>{t("people.blocked.friendsHeading")}</SectionHeading>
          <Joined>
            {friends.map(({ id, name }) => (
              <Blocked
                key={id}
                picture={<Initials name={name} size={40} />}
                title={name}
                onUnblock={() => model.people.unblock(id)}
              />
            ))}
          </Joined>
        </>
      )}
      {chats.length > 0 && (
        <>
          <SectionHeading>{t("people.blocked.chatsHeading")}</SectionHeading>
          <Joined>
            {chats.map((chat) => (
              <Blocked
                key={chat.id}
                picture={<PersonPicture person={chat.person} />}
                title={chatName(i18n, chat)}
                note={offerLine(i18n, chat.offer)}
                onUnblock={() => model.chats.unblock(chat.id)}
              />
            ))}
          </Joined>
        </>
      )}
    </Screen>
  );
}

function Blocked({
  picture,
  title,
  note,
  onUnblock,
}: {
  readonly picture: ReactNode;
  readonly title: string;
  readonly note?: string;
  readonly onUnblock: () => void;
}) {
  const { t } = useI18n();
  return (
    <Row
      leading={picture}
      trailing={
        <Button
          kind="raised"
          small
          label={t("people.blocked.unblock")}
          spokenLabel={`${t("people.blocked.unblock")}, ${note ?? title}`}
          onPress={onUnblock}
        />
      }
    >
      <RowText title={title} note={note} />
    </Row>
  );
}

const styles = StyleSheet.create({ note: { paddingHorizontal: 4, paddingBottom: 12 } });

import { useState } from "react";
import { ConnectionRows } from "@/ui/OfferFacts";
import { Joined } from "@/ui/Joined";
import { ErrorLine, InfoRow, Intro, Note, ProgressBar, StatusDot, TodoDot } from "@/ui/Notes";
import { ChatRow, PersonRow } from "@/ui/PersonRows";
import { HiddenAvatar } from "@/ui/people/HiddenPerson";
import { ClubPicture, Initials } from "@/ui/Photo";
import { AnswerRow, CheckboxRow, ChoiceCard, RadioRow, Row, RowText, SettingsRow, SwitchRow } from "@/ui/Row";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { cast } from "@/ui/art/cast";
import { Example } from "./Example";

const nothing = () => {};

export function RowsPart() {
  const [on, setOn] = useState(true);
  const [answer, setAnswer] = useState(1);
  return (
    <>
      <Example title="Settings">
        <Joined>
          <SettingsRow
            icon="key"
            label="Recovery key"
            value={
              <>
                <TodoDot />
                <Text variant="meta" strong>
                  Not saved
                </Text>
              </>
            }
            onPress={nothing}
          />
          <SettingsRow icon="bell" label="Notifications" onPress={nothing} />
          <SettingsRow icon="cash" label="Currency" value="CZK" onPress={nothing} />
          <SettingsRow icon="trash" label="Delete account" danger onPress={nothing} />
        </Joined>
      </Example>
      <Example title="Choices">
        <ChoiceCard
          title="Friends"
          note="Only people who added you too."
          chosen={answer === 0}
          onChoose={() => setAnswer(0)}
        />
        <ChoiceCard
          title="Friends of friends"
          note="38 friends and the people they know, and people who share your contacts."
          chosen={answer === 1}
          onChoose={() => setAnswer(1)}
        />
        <Joined>
          <CheckboxRow
            leading={<ClubPicture name="Brno Bitcoin klub" seed="bitcoiners" size={36} />}
            title="Brno Bitcoin klub"
            on={on}
            onChange={setOn}
          />
          <CheckboxRow
            leading={<ClubPicture name="Cyklo Vysočina" seed="cyclists" size={36} />}
            title="Cyklo Vysočina"
            on={!on}
            onChange={(next) => setOn(!next)}
          />
        </Joined>
        <Joined>
          <RadioRow title="Czechia (+420)" chosen={on} onChoose={() => setOn(true)} />
          <RadioRow title="Slovakia (+421)" chosen={!on} onChoose={() => setOn(false)} />
        </Joined>
        <Tile>
          <SwitchRow
            background="none"
            title="Requests"
            note="When someone answers your offer"
            on={on}
            onChange={setOn}
          />
          <SwitchRow
            background="none"
            label="Phone number"
            title="+420 777 000 214"
            note="Verified"
            on={!on}
            onChange={(next) => setOn(!next)}
          />
        </Tile>
        <Tile>
          <AnswerRow label="I have" value="Bitcoin" spokenLabel="Edit" onPress={nothing} />
          <AnswerRow label="Price" value="5 000 – 60 000 Kč" spokenLabel="Edit" onPress={nothing} />
        </Tile>
      </Example>
      <Example title="Connections">
        <ConnectionRows
          connections={[
            {
              key: "eva",
              text: "You both have Eva's number",
              name: "Eva Dvořáková",
              note: "Ask Eva about them",
              onAsk: nothing,
            },
            {
              key: "club",
              text: "In Brno Bitcoin klub",
              name: "Brno Bitcoin klub",
              club: "bitcoiners",
              note: "Shared in Brno Bitcoin klub. Anyone with the club link could join.",
            },
            { key: "number", text: "Has your number" },
          ]}
        />
      </Example>
      <Example title="People">
        <PersonRow picture={<Initials name="Jana Kováčová" />} name="Jana Kováčová" note="QR code" onPress={nothing} />
        <PersonRow
          picture={<Initials name="Taxi AAA" />}
          name="Taxi AAA"
          note="Left out"
          on={!on}
          onPress={() => setOn(!on)}
        />
      </Example>
      <Example title="Chats">
        <ChatRow
          picture={<HiddenAvatar look={cast.greenBobble} size={48} />}
          name="You both have Eva's number"
          when="17:38"
          preview="Dal jsem do obchodu pondělí 17:30, pět opravdu nestíhám."
          state={{ mark: "todo", text: "Trade: review proposal", tone: "todo" }}
          unread={1}
          unreadLabel="1 unread message"
          onPress={nothing}
        />
        <ChatRow
          picture={<HiddenAvatar look={cast.redHelmet} size={48} />}
          name="Also a friend of Tomáš"
          when="28 Dec"
          preview="Klidně v sobotu dopoledne."
          state={{ mark: "check", text: "Request accepted", tone: "ok" }}
          onPress={nothing}
        />
        <ChatRow
          picture={<Initials name="Lucie Benešová" size={48} />}
          name="Lucie Benešová"
          when="27 Dec"
          preview="Díky, sedí perfektně!"
          state={{ mark: "open", text: "Identities revealed", tone: "quiet" }}
          selected
          onPress={nothing}
        />
      </Example>
      <Example title="Notes">
        <Intro title="Choose contacts">Everyone is selected by default. Your choices are remembered.</Intro>
        <ProgressBar part={164} all={248} />
        <Text strong>Checked 164 of 248</Text>
        <InfoRow icon="server">Directories see your number while verifying it, then do not store it.</InfoRow>
        <InfoRow icon="cash" colour="ink">
          Count the cash together. Hand it over when you see the bitcoin arrive.
        </InfoRow>
        <InfoRow icon="alert" colour="warn" title="Fewer than five friends">
          They may guess it is you.
        </InfoRow>
        <ErrorLine>That code did not match. Check the message and try again.</ErrorLine>
        <Joined>
          {(["ok", "warn", "bad"] as const).map((colour) => (
            <Row key={colour} compact trailing={<StatusDot colour={colour} />}>
              <RowText title={colour} large={false} />
            </Row>
          ))}
        </Joined>
        <Note>They see your message and the friends, contacts and clubs you have in common, or that you may be in their contacts. They do not see your name, but may guess it.</Note>
      </Example>
    </>
  );
}

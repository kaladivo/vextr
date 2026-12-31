import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import {
  type AnswerProblem,
  type Chat,
  type MyDetails,
  model,
  REVEAL_FIELDS,
  type RevealField,
  type RevealQuestion,
  useMe,
  useMyDetails,
} from "@/model";
import { usePhotoSource } from "@/screens/shared/usePhotoSource";
import { Button } from "@/ui/Button";
import { ErrorLine, InfoRow, Note } from "@/ui/Notes";
import { RevealPerson } from "@/ui/people/RevealPerson";
import { lookOf } from "@/ui/people/look";
import { RoundPhoto } from "@/ui/Photo";
import { arrow, Row, RowText, SwitchRow } from "@/ui/Row";
import { SheetScreen, useCloseSheet, useSheetArtHeight } from "@/ui/sheet";
import { Text } from "@/ui/Text";
import { useColours } from "@/ui/theme";
import { Tile } from "@/ui/Tile";
import { OpenChat } from "./OpenChat";
import { fieldWords, shortNpub } from "./words";

/** How long the leaf takes to close before the sheet goes away. */
const LEAF_CLOSES = 200;

export function RevealScreen({ id }: { readonly id: string }) {
  return <OpenChat id={id}>{(chat) => <Reveal chat={chat} />}</OpenChat>;
}

const isSame = (some: readonly RevealField[], others: readonly RevealField[]) =>
  some.length === others.length && some.every((field) => others.includes(field));

/** A phone number and an npub find a person anywhere, so nobody shares them without choosing them. */
const PRECISE: readonly RevealField[] = ["phone", "npub"];

const suggested = ({ reveal: { sent } }: Chat, mine: MyDetails, asked: readonly RevealField[] | null) =>
  (asked ?? REVEAL_FIELDS).filter(
    (field) => !PRECISE.includes(field) && mine[field] !== null && (asked !== null || !sent.includes(field)),
  );

function Reveal({ chat }: { readonly chat: Chat }) {
  const i18n = useI18n();
  const { t } = i18n;
  const mine = useMyDetails();
  const now = chat.reveal.question;
  // The sheet shows the question it was opened with, also while it slides away after the answer.
  const [question, setQuestion] = useState<RevealQuestion>(now);
  // Their answer to my question can come while it is open.
  const isAnswered = question.state === "you asked" && now.state !== "you asked";
  if (isAnswered && now.state !== "none") setQuestion(now);
  const asked = question.state === "they asked" ? question.fields : null;
  const [changed, setChosen] = useState<readonly RevealField[] | null>(null);
  const chosen = changed ?? suggested(chat, mine, asked);
  const [isLeafClosed, setIsLeafClosed] = useState(false);
  const chatPage = { pathname: "/chat/[id]", params: { id: chat.id } } as const;

  if (question.state === "waiting for theirs" || isAnswered)
    return <Redirect href={{ pathname: "/chat/[id]/revealed", params: { id: chat.id } }} />;
  if (question.state === "you asked")
    return (
      <SheetScreen fallback={chatPage} title={t("chats.reveal.button")} intro={t("chats.reveal.waiting")}>
        <InfoRow icon="time">{t("chats.reveal.youAsked", { fields: fieldWords(i18n, question.fields) })}</InfoRow>
        <InfoRow icon="hidden">{t("chats.reveal.askIsFinal")}</InfoRow>
      </SheetScreen>
    );

  const leaves = { look: lookOf(chat.person.avatar), theirs: asked !== null && !isLeafClosed };
  const isAsking = asked === null;
  return (
    <SheetScreen
      fallback={chatPage}
      title={t("chats.reveal.question")}
      intro={
        asked
          ? `${t("chats.reveal.incoming.body", { fields: fieldWords(i18n, asked) })} ${t("chats.reveal.nothingSent")}`
          : t("chats.reveal.subtitle")
      }
      art={<TopArt {...leaves} />}
      sideArt={<SideArt {...leaves} hasWords={!isAsking} />}
      footer={
        asked && question.state === "they asked" ? (
          <Answer
            chatId={chat.id}
            questionId={question.id}
            asked={asked}
            chosen={chosen}
            onChanged={() => setQuestion(now)}
            onDecline={() => setIsLeafClosed(true)}
          />
        ) : (
          <Ask chatId={chat.id} chosen={chosen} />
        )
      }
    >
      {question.state === "they declined" && (
        <View style={styles.declined}>
          <InfoRow icon="close">{t("chats.reveal.declined")}</InfoRow>
        </View>
      )}
      <Fields
        mine={mine}
        asked={asked}
        chosen={chosen}
        onChange={(field, isOn) =>
          setChosen(REVEAL_FIELDS.filter((other) => (other === field ? isOn : chosen.includes(other))))
        }
      />
      {isAsking && <Note>{`${t("chats.reveal.previewNote")} ${t("chats.reveal.askIsFinal")}`}</Note>}
      {asked && chosen.length > 0 && (
        <Note>
          {isSame(asked, chosen)
            ? t("chats.reveal.sharingIsFinal")
            : `${t("chats.reveal.askLessNote")} ${t("chats.reveal.askIsFinal")}`}
        </Note>
      )}
    </SheetScreen>
  );
}

type Leaves = { readonly look: ReturnType<typeof lookOf>; readonly theirs: boolean };

const TopArt = (leaves: Leaves) => <RevealPerson {...leaves} size={useSheetArtHeight()} yours={false} />;

/** On a wide screen, with "They asked" and "Your turn". Before a question it is nobody's turn. */
function SideArt({ look, theirs, hasWords }: Leaves & { readonly hasWords: boolean }) {
  const { t } = useI18n();
  const colours = useColours();
  return (
    <View style={[styles.side, { backgroundColor: colours.art }]}>
      {hasWords && (
        <View style={styles.sideWords}>
          <Text variant="meta" strong cap={1.2}>
            {t("chats.reveal.theyAsked")}
          </Text>
          <Text variant="meta" strong cap={1.2}>
            {t("chats.reveal.yourTurn")}
          </Text>
        </View>
      )}
      <RevealPerson look={look} size={380} theirs={theirs} yours={false} />
    </View>
  );
}

/** My own values, so that it is clear what leaves this phone. */
function Fields({
  mine,
  asked,
  chosen,
  onChange,
}: {
  readonly mine: MyDetails;
  readonly asked: readonly RevealField[] | null;
  readonly chosen: readonly RevealField[];
  readonly onChange: (field: RevealField, isOn: boolean) => void;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const close = useCloseSheet();
  const photo = usePhotoSource(mine.photo);
  const isVerified = useMe().phones.some(({ isMain, verified }) => isMain && verified);
  const helpers = {
    name: t("chats.reveal.fields.nameHelper"),
    photo: t("chats.reveal.fields.photoHelper"),
    phone: t(isVerified ? "chats.reveal.revealed.verified" : "chats.reveal.revealed.notVerified"),
    npub: t("chats.reveal.fields.npubHelper"),
  };
  const values = { name: mine.name, photo: null, phone: mine.phone, npub: mine.npub && shortNpub(mine.npub) };
  return (
    <Tile>
      {REVEAL_FIELDS.map((field) => {
        const label = t(`chats.reveal.fields.${field}`);
        if (mine[field] === null)
          return (
            <Row
              key={field}
              background="none"
              onPress={() => close(() => router.push(field === "npub" ? "/bring/nostr" : "/account/me"))}
              aria-label={`${label}, ${t("chats.reveal.setInAccount")}`}
              trailing={arrow}
            >
              <RowText title={label} note={t("chats.reveal.setInAccount")} />
            </Row>
          );
        const value = values[field];
        const isAskedFor = asked === null || asked.includes(field);
        const isTheirWish = asked !== null && isAskedFor && PRECISE.includes(field) && !chosen.includes(field);
        const note = isTheirWish ? t("chats.reveal.askedFor") : isAskedFor ? helpers[field] : t("chats.reveal.notAsked");
        return (
          <SwitchRow
            key={field}
            background="none"
            title={value ?? label}
            {...(value !== null && { label })}
            note={note}
            spokenLabel={[label, value].filter(Boolean).join(", ")}
            on={chosen.includes(field)}
            onChange={(isOn) => onChange(field, isOn)}
            extra={field === "photo" && photo && <RoundPhoto source={photo} size={36} />}
          />
        );
      })}
    </Tile>
  );
}

function Answer({
  chatId,
  questionId,
  asked,
  chosen,
  onChanged,
  onDecline,
}: {
  readonly chatId: string;
  readonly questionId: string;
  readonly asked: readonly RevealField[];
  readonly chosen: readonly RevealField[];
  /** They asked something else in the meantime. */
  readonly onChanged: () => void;
  readonly onDecline: () => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const router = useRouter();
  const close = useCloseSheet();
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<AnswerProblem | null>(null);
  const isWhole = isSame(asked, chosen);
  const isLess = chosen.every((field) => asked.includes(field));
  const fields = fieldWords(i18n, chosen);

  const fail = (reason: AnswerProblem) => {
    setProblem(reason);
    if (reason === "question changed") onChanged();
  };
  const share = async () => {
    setProblem(null);
    setIsSending(true);
    const sent = await model.reveal.accept(chatId, questionId);
    setIsSending(false);
    if (sent.ok) close(() => router.push({ pathname: "/chat/[id]/revealed", params: { id: chatId } }));
    else fail(sent.reason);
  };
  const askInstead = () => {
    const sent = model.reveal.askInstead(chatId, questionId, chosen);
    if (sent.ok) close();
    else fail(sent.reason === "nothing chosen" ? "not set" : sent.reason);
  };
  const decline = () => {
    onDecline();
    setTimeout(() => close(() => model.reveal.decline(chatId, questionId)), LEAF_CLOSES);
  };

  const problems = {
    "question changed": t("chats.reveal.questionChanged"),
    "not set": t("chats.reveal.setInAccount"),
    "signer refused": t("chats.reveal.signerRefused"),
    "signer unreachable": t("chats.reveal.signerUnreachable"),
  };
  const label = isWhole
    ? t("chats.reveal.shareFields", { fields })
    : isLess
      ? t("chats.reveal.askLess", { fields })
      : t("chats.reveal.askFor", { fields });
  return (
    <>
      {problem && (
        <View style={styles.problem}>
          <ErrorLine>{problems[problem]}</ErrorLine>
        </View>
      )}
      <Button
        label={chosen.length === 0 ? t("chats.reveal.emptyError") : label}
        disabled={chosen.length === 0}
        busy={isSending}
        onPress={() => (isWhole ? void share() : askInstead())}
      />
      <Button kind="text" label={t("chats.reveal.incoming.decline")} disabled={isSending} onPress={decline} />
    </>
  );
}

function Ask({ chatId, chosen }: { readonly chatId: string; readonly chosen: readonly RevealField[] }) {
  const { t } = useI18n();
  const close = useCloseSheet();
  const [hasProblem, setHasProblem] = useState(false);
  return (
    <>
      {hasProblem && (
        <View style={styles.problem}>
          <ErrorLine>{t("chats.reveal.emptyError")}</ErrorLine>
        </View>
      )}
      <Button
        label={t("chats.reveal.askButton")}
        onPress={() => {
          if (model.reveal.ask(chatId, chosen).ok) close();
          else setHasProblem(true);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  side: { flex: 1, width: "100%", alignItems: "center", justifyContent: "flex-end", overflow: "hidden" },
  sideWords: {
    position: "absolute",
    top: 24,
    left: 20,
    right: 20,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  declined: { marginTop: -8, marginBottom: 12 },
  problem: { marginTop: -8, paddingBottom: 10 },
});

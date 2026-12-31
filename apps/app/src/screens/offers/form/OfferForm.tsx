import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Platform,
  type ScrollViewInstance,
  StyleSheet,
  type TextInstance,
  View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { type I18n, useI18n } from "@/i18n";
import { offerPaymentWords, placeWords, premiumWords, priceWords } from "@/i18n/words";
import {
  type AudienceFacts,
  type DraftId,
  type DraftPage,
  hasReceivers,
  model,
  type OfferDraft,
  readPrice,
  useAudience,
} from "@/model";
import { Button } from "@/ui/Button";
import { BackHeader } from "@/ui/Header";
import { useKeyboardIsOpen } from "@/ui/keyboard";
import { AnswerRow } from "@/ui/Row";
import { Note } from "@/ui/Notes";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { Tile } from "@/ui/Tile";
import { useIsInFront } from "@/ui/sheet/removal";
import { PaneContext, useColours, usePane, useRoom } from "@/ui/theme";
import { useAndroidBack } from "@/ui/useAndroidBack";
import { useIsSettled } from "@/ui/useIsSettled";
import { usesMouse } from "@/ui/usesMouse";
import { audienceWords, summaryWords } from "../words";
import { AudienceStep } from "./AudienceStep";
import { KindStep } from "./KindStep";
import { Preview, PreviewPanel } from "./Preview";
import { PriceStep } from "./PriceStep";
import { problemsOf, type Step, STEPS, stepOf } from "./step";
import { WhereStep } from "./WhereStep";
import { WordsStep } from "./WordsStep";

const fields = {
  kind: KindStep,
  price: PriceStep,
  words: WordsStep,
  where: WhereStep,
  audience: AudienceStep,
} as const;

const questionKeys = {
  kind: "newOffer.what.question",
  price: "newOffer.price.question",
  words: "newOffer.details.question",
  where: "newOffer.whereHow.question",
  audience: "newOffer.audience.question",
} as const satisfies Record<Step, string>;

const BESIDE_FROM = 690;
const ROOMY_FROM = 900;
/** Form, gap and preview. */
const MAX_BOTH = 1040;

/** Where a draft goes on: at the first question that has no good answer yet. */
const firstOpen = ({ problems }: DraftPage): Step => {
  const [problem] = problems;
  return problem ? stepOf(problem.step) : "audience";
};

/** One question at a time. Those that were answered fold into lines above or below it, and a tap opens them again. */
export function OfferForm({
  id,
  page,
  start,
  title,
  finishLabel,
  onClose,
  onDiscard,
  onPublished,
}: {
  readonly id: DraftId;
  readonly page: DraftPage;
  /** Edits this one answer. Everything else is answered already. */
  readonly start?: Step;
  readonly title: string;
  readonly finishLabel: string;
  readonly onClose: () => void;
  readonly onDiscard: () => void;
  readonly onPublished: (offerId: string) => void;
}) {
  const { t } = useI18n();
  const pane = usePane();
  const { width } = pane;
  const { isLow } = useRoom();
  // The keyboard of a tablet makes the window of a browser low, too, and the field would lose the focus.
  const [startedLow] = useState(isLow);
  const colours = useColours();
  const { draft, preview } = page;
  const [isRestored, setIsRestored] = useState(page.restored || (id === "new" && (draft.type !== null || draft.side !== null)));
  const [open, setOpen] = useState<Step>(start ?? firstOpen(page));
  const [answered, setAnswered] = useState<ReadonlySet<Step>>(
    () => new Set(start ? STEPS : STEPS.slice(0, STEPS.indexOf(open))),
  );
  const [tried, setTried] = useState<ReadonlySet<Step>>(() => new Set());
  const scroll = useRef<ScrollViewInstance>(null);

  const problems = problemsOf(page, open);
  const next = STEPS.find((step) => step !== open && (!answered.has(step) || problemsOf(page, step).length > 0));
  const isLast = next === undefined;
  const facts = useAudience();
  /** With an error or no choice there is nothing to say yet. */
  const isSavedForLater = !start && draft.audience.to !== null && !hasReceivers(draft.audience, facts);
  const change = (changes: Partial<OfferDraft>) => model.drafts.change(id, changes);

  const show = (step: Step) => {
    setOpen(step);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const goTo = (step: Step) => {
    setIsRestored(false);
    setAnswered(new Set([...answered, open]));
    show(step);
  };
  const isSettled = useIsSettled(open);
  const goOn = () => {
    if (!isSettled()) return;
    setTried(new Set([...tried, open]));
    if (problems.length > 0) return;
    if (next) return goTo(next);
    const outcome = model.drafts.publish(id);
    if (outcome.ok) onPublished(outcome.value);
  };

  /** The first question needs no button: the second answer is the end of it. */
  const movesOn = open === "kind" && !answered.has("kind") && next;
  const changeKind = (changes: Partial<OfferDraft>) => {
    change(changes);
    const { type, side } = { ...draft, ...changes };
    if (type && side && movesOn) goTo(movesOn);
  };

  const Fields = fields[open];
  const place = STEPS.indexOf(open);
  /** The places that are found while typing need the room of the button. */
  const isFinding = useKeyboardIsOpen() && open === "where";
  useAndroidBack(() => {
    const previous = start ? undefined : STEPS[place - 1];
    if (previous) show(previous);
    else onClose();
  }, useIsInFront());

  const isBeside = width >= BESIDE_FROM && !startedLow;
  const form = (
    <Screen
      wide={isBeside}
      scrollRef={scroll}
      header={<BackHeader title={title} icon="close" onBack={onClose} />}
      footer={
        isFinding || movesOn ? undefined : (
          <View>
            <Button
              label={isLast ? (isSavedForLater ? t("newOffer.publish.saveOffer") : finishLabel) : t("common.actions.continue")}
              disabled={open === "kind" && problems.length > 0}
              onPress={goOn}
            />
            {isLast && !start && !isSavedForLater && <Note>{t("newOffer.publish.backgroundNote")}</Note>}
          </View>
        )
      }
    >
      <Answers steps={STEPS.slice(0, place)} answered={answered} draft={draft} onOpen={show} />
      <Question key={open} title={t(questionKeys[open])} isFirst={place === 0}>
        <Fields
          id={id}
          draft={draft}
          change={open === "kind" ? changeKind : change}
          problems={tried.has(open) ? problems : []}
          {...(usesMouse && { onEnter: goOn })}
        />
      </Question>
      <View style={styles.after}>
        <Answers steps={STEPS.slice(place + 1)} answered={answered} draft={draft} onOpen={show} />
      </View>
      {isRestored && <Restored onDiscard={onDiscard} />}
      {!isBeside && preview && <Preview offer={preview} />}
    </Screen>
  );
  if (!isBeside) return form;
  const isRoomy = width >= ROOMY_FROM;
  const outside = isRoomy ? 40 : 16;
  const gap = isRoomy ? 40 : 20;
  const both = Math.min(width - 2 * outside, MAX_BOTH);
  const previewWidth = Math.min(Math.round((both - gap) * 0.45), 440);
  const formWidth = both - gap - previewWidth + pane.left + pane.right;
  return (
    <View style={[styles.columns, { gap: gap - pane.right, backgroundColor: colours.page }]}>
      <PaneContext value={{ ...pane, width: formWidth }}>
        <View style={{ width: formWidth, marginLeft: -pane.left }}>{form}</View>
      </PaneContext>
      <PreviewPanel offer={preview} style={{ width: previewWidth }} />
    </View>
  );
}

/**
 * The heading takes the focus when a question opens, so that a screen reader and the Tab key go on from there. It does
 * not fade in, because a browser gives no focus to what cannot be seen yet.
 */
function Question({
  title,
  isFirst,
  children,
}: {
  readonly title: string;
  readonly isFirst: boolean;
  readonly children: ReactNode;
}) {
  const heading = useRef<TextInstance>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return AccessibilityInfo.announceForAccessibility(title);
    if (!(heading.current instanceof HTMLElement)) return;
    heading.current.tabIndex = -1;
    heading.current.focus();
  }, [title]);
  return (
    <>
      <Text ref={heading} variant="heading" level={2} style={[styles.heading, isFirst && styles.firstHeading]}>
        {title}
      </Text>
      <Animated.View entering={FadeIn.duration(180)}>{children}</Animated.View>
    </>
  );
}

const joined = (...parts: readonly string[]) => parts.filter(Boolean).join(" · ");

type Answer = { readonly label?: string; readonly value: string; readonly note?: string };

const answerOf = (i18n: I18n, noText: string, draft: OfferDraft, facts: AudienceFacts, step: Step): Answer => {
  const { t } = i18n;
  const { type, side, title, text, payments, inPerson, areas, audience } = draft;
  switch (step) {
    case "kind":
      return { value: type && side ? summaryWords(i18n, type, side) : "" };
    case "price": {
      const price = readPrice(draft);
      const label = t("offerDetail.labels.price");
      if (!price) return { label, value: "" };
      return {
        label,
        value: priceWords(i18n, price),
        ...(price.type === "bitcoin" && { note: premiumWords(i18n, price.premium) }),
      };
    }
    case "words":
      return title && type !== "bitcoin"
        ? { label: t("newOffer.details.titleLabel"), value: title }
        : { label: t("newOffer.details.textLabel"), value: text || noText };
    case "where":
      return {
        label: t("offerDetail.labels.place"),
        value: joined(
          placeWords(i18n, { areas: inPerson ? areas : [], remote: draft.remote }),
          type ? offerPaymentWords(i18n, { type, payments }) : "",
        ),
      };
    case "audience": {
      const clubs = facts.clubs.filter(({ circle }) => audience.clubs.includes(circle)).map(({ name }) => name);
      const hasAnswer = audience.to !== null || clubs.length > 0;
      return {
        label: t("newOffer.audience.question"),
        value: hasAnswer ? audienceWords(i18n, { to: audience.to, clubs }) : "",
      };
    }
  }
};

function Answers({
  steps,
  answered,
  draft,
  onOpen,
}: {
  readonly steps: readonly Step[];
  readonly answered: ReadonlySet<Step>;
  readonly draft: OfferDraft;
  readonly onOpen: (step: Step) => void;
}) {
  const i18n = useI18n();
  const { t } = useI18n();
  const facts = useAudience();
  const shown = steps.filter((step) => answered.has(step));
  if (shown.length === 0) return null;
  return (
    <Tile>
      {shown.map((step) => (
        <AnswerRow
          key={step}
          {...answerOf(i18n, t("newOffer.details.noText"), draft, facts, step)}
          spokenLabel={i18n.t("common.actions.edit")}
          onPress={() => onOpen(step)}
        />
      ))}
    </Tile>
  );
}

function Restored({ onDiscard }: { readonly onDiscard: () => void }) {
  const { t } = useI18n();
  return (
    <View style={styles.restored}>
      <Text variant="meta" colour="ink2">
        {t("newOffer.draftRestored")}
      </Text>
      <Button kind="text" small label={t("newOffer.discardDraft")} onPress={onDiscard} />
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flex: 1, flexDirection: "row", justifyContent: "center" },
  heading: { paddingTop: 26, paddingBottom: 12, paddingHorizontal: 4 },
  firstHeading: { paddingTop: 12 },
  after: { paddingTop: 24 },
  restored: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", paddingHorizontal: 4 },
});

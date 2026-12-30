import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useI18n } from "@/i18n";
import type { TradeTerm } from "@/model/trade";
import { Button } from "../Button";
import { Icon, type IconName } from "../Icon";
import { Joined, useCorners } from "../Joined";
import { TodoDot } from "../Notes";
import { Row } from "../Row";
import { Text } from "../Text";
import { radius, useColours, useTextScale } from "../theme";
import { Tile } from "../Tile";
import { Touch } from "../Touch";

export type TradeState = "nothingYet" | "theyProposed" | "youProposed" | "agreed" | "changed" | "done";

export type TermLine = {
  readonly term: TradeTerm;
  readonly label: string;
  readonly value: string;
  /** Under the amount: the rate and what it makes in bitcoin. */
  readonly note?: string | undefined;
  /** Compared with the last proposal. Null when there is nothing to compare with. */
  readonly changed: boolean | null;
  /** The value before the change, for the sheet. */
  readonly was?: string | undefined;
};

const icons: Readonly<Record<TradeTerm, IconName>> = { amount: "cash", place: "pin", time: "time", payment: "bolt" };

function StateLine({ state }: { readonly state: TradeState }) {
  const { t } = useI18n();
  const text = t(`chats.trade.states.${state}`);
  if (state === "agreed" || state === "done")
    return (
      <View style={styles.state}>
        <Icon name="check" size={16} colour="ok" />
        <Text variant="meta" strong colour="ok">
          {text}
        </Text>
      </View>
    );
  if (state === "changed")
    return (
      <View style={styles.state}>
        <TodoDot />
        <Text variant="meta" strong>
          {text}
        </Text>
      </View>
    );
  return (
    <Text variant="meta" colour="ink2">
      {text}
    </Text>
  );
}

function Mark({ changed }: { readonly changed: boolean }) {
  const { t } = useI18n();
  if (!changed)
    return (
      <Text variant="meta" colour="ink2">
        {t("chats.trade.unchanged")}
      </Text>
    );
  return (
    <View style={styles.state}>
      <TodoDot />
      <Text variant="meta" strong>
        {t("chats.trade.changed")}
      </Text>
    </View>
  );
}

function Terms({
  lines,
  marked,
  detailed,
  oneColumn,
}: {
  readonly lines: readonly TermLine[];
  readonly marked: boolean;
  readonly detailed: boolean;
  readonly oneColumn: boolean;
}) {
  const { t } = useI18n();
  const halfWidth = 9 * 15 * useTextScale();
  const columnWidth = oneColumn ? "100%" : halfWidth;
  return (
    <View style={styles.terms}>
      {lines.map(({ term, label, value, note, changed, was }) => (
        <View key={term} style={[styles.term, { flexBasis: columnWidth }]}>
          <View style={styles.termLabel}>
            <Text variant="meta" colour="ink2">
              {marked && changed !== null ? `${label} · ` : label}
            </Text>
            {marked && changed !== null && <Mark changed={changed} />}
          </View>
          <Text strong>{value}</Text>
          {note !== undefined && (
            <Text variant="meta" colour="ink2">
              {note}
            </Text>
          )}
          {detailed && marked && was !== undefined && (
            <Text variant="meta" colour="ink2">
              {t("chats.trade.was", { value: was })}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

const Title = () => {
  const { t } = useI18n();
  return <Text variant="trade">{t("chats.trade.rowLabel")}</Text>;
};

/** "You are both still hidden" and the button that opens the reveal sheet. Never a part of the terms. */
export function RevealRow({
  text,
  action,
  onPress,
  picture = <Icon name="hidden" size={22} colour="ink2" />,
  strong = false,
}: {
  readonly text: string;
  /** Without it there is nothing to do but wait. */
  readonly action?: string | undefined;
  readonly onPress?: () => void;
  readonly picture?: ReactNode;
  readonly strong?: boolean;
}) {
  return (
    <Row
      compact
      leading={<View style={styles.revealPicture}>{picture}</View>}
      {...(action !== undefined &&
        onPress && {
          trailing: <Button kind="raised" small label={action} onPress={onPress} style={styles.revealButton} />,
        })}
    >
      <Text strong={strong}>{text}</Text>
    </Row>
  );
}

type TradeSummaryProps = {
  readonly state: TradeState;
  readonly lines: readonly TermLine[];
  /** "Agree to 10 000 Kč, Mon 17:30" */
  readonly agreeLabel: string;
  readonly onAgree: () => void;
  /** Opens the trade sheet. */
  readonly onOpen: () => void;
  /** Without a time there is nothing for a calendar. */
  readonly onCalendar?: (() => void) | undefined;
  readonly onDone: () => void;
  /** With room for it: "Suggest changes" next to the main button, and the values before a change. */
  readonly onSuggest?: (() => void) | undefined;
  /** In the column beside the messages: one term below the other, and a line that says what the state means. */
  readonly beside?: boolean;
  /** Under the terms of a finished trade: "End offer". */
  readonly onEndOffer?: (() => void) | undefined;
};

/** Under the chat header: the four terms, one button for all of them, and the reveal as a row of its own. */
export function TradeBlock({
  reveal,
  ...summary
}: TradeSummaryProps & { /** A RevealRow. */ readonly reveal?: ReactNode }) {
  const colours = useColours();
  return (
    <View style={[styles.block, { backgroundColor: colours.page }]}>
      <Joined>
        <TradeSummary {...summary} />
        {reveal}
      </Joined>
    </View>
  );
}

const explanations = {
  youProposed: "chats.trade.pinned.waiting",
  changed: "chats.trade.pinned.reviewChange",
  done: "chats.trade.done.body",
} as const;

/** The trade as one row of a Joined group. */
export function TradeSummary({
  state,
  lines,
  agreeLabel,
  onAgree,
  onOpen,
  onCalendar,
  onDone,
  onSuggest,
  beside = false,
  onEndOffer,
}: TradeSummaryProps) {
  const { t } = useI18n();
  const suggest = onSuggest && (
    <Button kind="raised" small grow label={t("chats.trade.sheet.changeButton")} onPress={onSuggest} />
  );
  const agree = (
    <>
      <Button small grow label={agreeLabel} onPress={onAgree} />
      {suggest}
    </>
  );
  const buttons = {
    nothingYet: <Button small grow label={t("chats.trade.pinned.proposeAction")} onPress={onOpen} />,
    theyProposed: agree,
    changed: agree,
    youProposed: suggest,
    agreed: (
      <>
        {onCalendar && (
          <Button kind="raised" small grow label={t("chats.trade.pinned.addCalendar")} onPress={onCalendar} />
        )}
        <Button kind="raised" small grow label={t("chats.trade.pinned.markDone")} onPress={onDone} />
      </>
    ),
    done: onEndOffer && <Button kind="raised" small grow label={t("chats.trade.done.endOffer")} onPress={onEndOffer} />,
  }[state];
  const explanation = beside && state in explanations ? explanations[state as keyof typeof explanations] : undefined;
  const isEmpty = state === "nothingYet";
  const spoken = [
    t("chats.trade.rowLabel"),
    t(`chats.trade.states.${state}`),
    ...lines.map(({ label, value }) => `${label} ${value}`),
  ];
  return (
    <TradeTile>
      <Touch onPress={onOpen} aria-label={spoken.join(", ")} style={styles.summary}>
        <View style={styles.head}>
          <Title />
          {!isEmpty && <StateLine state={state} />}
        </View>
        {isEmpty ? (
          <Text variant="meta" colour="ink2">
            {t("chats.trade.pinned.propose")}
          </Text>
        ) : (
          <Terms
            lines={lines}
            marked={state !== "agreed" && state !== "done"}
            detailed={onSuggest !== undefined}
            oneColumn={beside}
          />
        )}
        {explanation && (
          <Text variant="meta" colour="ink2">
            {t(explanation)}
          </Text>
        )}
      </Touch>
      {buttons && <View style={styles.buttons}>{buttons}</View>}
    </TradeTile>
  );
}

function TradeTile({ children }: { readonly children: ReactNode }) {
  const colours = useColours();
  return <View style={[styles.tile, useCorners(), { backgroundColor: colours.tile }]}>{children}</View>;
}

/** The short form of the block: the word Trade, what changed, and Review. It has no Agree, because it does not show all the terms. */
export function TradeStrip({
  state,
  changed,
  onReview,
}: {
  readonly state: TradeState;
  /** The labels of the terms that changed, for example "Time". */
  readonly changed: readonly string[];
  readonly onReview: () => void;
}) {
  const { t } = useI18n();
  const isTheirTurn = state === "youProposed" || state === "agreed" || state === "done";
  const action = isTheirTurn ? "waitingAction" : state === "nothingYet" ? "proposeAction" : "reviewAction";
  const [term] = changed;
  return (
    <Tile style={styles.strip}>
      <Title />
      <View style={[styles.stripText, { flexBasis: 100 * useTextScale() }]}>
        {state === "theyProposed" && term !== undefined ? (
          <View style={styles.state}>
            <TodoDot />
            <Text variant="meta" strong style={styles.shrink}>
              {`${changed.length > 1 ? changed.length : `${term}:`} ${t("chats.trade.changed").toLowerCase()}`}
            </Text>
          </View>
        ) : (
          state !== "nothingYet" && <StateLine state={state} />
        )}
      </View>
      <View style={styles.stripButton}>
        <Button
          kind={isTheirTurn ? "raised" : "main"}
          small
          label={t(`chats.trade.pinned.${action}`)}
          onPress={onReview}
        />
      </View>
    </Tile>
  );
}

/** The four terms in the sheet, with the value before a change. */
export function TradeTerms({ lines }: { readonly lines: readonly TermLine[] }) {
  const { t } = useI18n();
  return (
    <Joined>
      {lines.map(({ term, label, value, note, changed, was }) => (
        <Row
          key={term}
          leading={<Icon name={icons[term]} size={20} colour="ink2" />}
          {...(changed !== null && { trailing: <Mark changed={changed} /> })}
        >
          <Text variant="meta" colour="ink2">
            {label}
          </Text>
          <Text variant="large" strong>
            {value}
          </Text>
          {note !== undefined && <Text variant="meta">{note}</Text>}
          {was !== undefined && (
            <Text variant="meta" colour="ink2">
              {t("chats.trade.was", { value: was })}
            </Text>
          )}
        </Row>
      ))}
    </Joined>
  );
}

const styles = StyleSheet.create({
  block: { marginHorizontal: 16, borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  tile: { paddingTop: 10, paddingBottom: 8, paddingLeft: 14, paddingRight: 14, gap: 10 },
  summary: { gap: 6 },
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 8,
  },
  state: { flexDirection: "row", alignItems: "center", gap: 4 },
  terms: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 10 },
  term: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  termLabel: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  revealPicture: { width: 24, alignItems: "center" },
  revealButton: { marginRight: -10 },
  strip: {
    marginHorizontal: 16,
    minHeight: 52,
    borderRadius: radius.button,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
    paddingLeft: 14,
    paddingRight: 4,
  },
  // The text takes the free room, but a button that falls to its own line fills that line.
  stripText: { flexGrow: 1000, flexShrink: 1, minWidth: 0 },
  stripButton: { flexGrow: 1 },
  shrink: { flexShrink: 1 },
});
